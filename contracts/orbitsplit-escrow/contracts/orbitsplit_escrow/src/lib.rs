#![no_std]

use soroban_sdk::{
    contract, contracterror, contractevent, contractimpl, contracttype, token, Address, Env, Map,
    String, Vec,
};

/// Maximum number of recipients allowed in a single escrow batch.
/// Keeps creation & status inspection comfortably within Soroban CPU/ledger footprint limits.
/// `claim` and `refund_unclaimed` execute in O(1) without iterating over recipients.
pub const MAX_BATCH_RECIPIENTS: u32 = 25;

const PERSISTENT_LIFETIME_THRESHOLD: u32 = 17_280;
const PERSISTENT_BUMP_AMOUNT: u32 = 518_400;

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq, PartialOrd, Ord)]
#[repr(u32)]
pub enum EscrowError {
    AlreadyInitialized = 1,
    NotInitialized = 2,
    BatchNotFound = 3,
    EmptyRecipients = 4,
    BatchLimitExceeded = 5,
    MismatchedLengths = 6,
    InvalidExpiry = 7,
    NonPositiveAmount = 8,
    DuplicateRecipient = 9,
    ArithmeticOverflow = 10,
    AlreadyReleased = 11,
    NotReleased = 12,
    AlreadyRefunded = 13,
    BatchExpired = 14,
    NotExpiredYet = 15,
    RecipientNotInBatch = 16,
    AlreadyClaimed = 17,
    NothingToRefund = 18,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct EscrowBatch {
    pub id: u64,
    pub owner: Address,
    pub token: Address,
    pub label: String,
    pub total_funded: i128,
    pub total_claimed: i128,
    pub total_refunded: i128,
    pub recipient_count: u32,
    pub claimed_count: u32,
    pub expiry_timestamp: u64,
    pub created_at: u64,
    pub released: bool,
    pub refunded: bool,
    pub recipients: Vec<Address>,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Allocation {
    pub amount: i128,
    pub claimed: bool,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct RecipientStatus {
    pub recipient: Address,
    pub amount: i128,
    pub claimed: bool,
}

#[contracttype]
#[derive(Clone)]
pub enum DataKey {
    Admin,
    BatchCount,
    Batch(u64),
    Allocation(u64, Address),
}

#[contractevent]
pub struct Initialized {
    #[topic]
    pub admin: Address,
}

#[contractevent]
pub struct BatchCreated {
    #[topic]
    pub batch_id: u64,
    #[topic]
    pub owner: Address,
    pub token: Address,
    pub total_funded: i128,
    pub recipient_count: u32,
    pub expiry_timestamp: u64,
}

#[contractevent]
pub struct BatchReleased {
    #[topic]
    pub batch_id: u64,
    #[topic]
    pub owner: Address,
}

#[contractevent]
pub struct AllocationClaimed {
    #[topic]
    pub batch_id: u64,
    #[topic]
    pub recipient: Address,
    pub amount: i128,
}

#[contractevent]
pub struct BatchRefunded {
    #[topic]
    pub batch_id: u64,
    #[topic]
    pub owner: Address,
    pub amount: i128,
}

#[contract]
pub struct OrbitSplitEscrow;

#[contractimpl]
impl OrbitSplitEscrow {
    /// Initializes the escrow contract with an administrative address.
    pub fn initialize(env: Env, admin: Address) -> Result<(), EscrowError> {
        if env.storage().instance().has(&DataKey::Admin) {
            return Err(EscrowError::AlreadyInitialized);
        }
        admin.require_auth();
        env.storage().instance().set(&DataKey::Admin, &admin);
        env.storage().instance().set(&DataKey::BatchCount, &0u64);
        Initialized { admin }.publish(&env);
        Ok(())
    }

    /// Creates a new funded escrow batch by transferring `sum(amounts)` of `token`
    /// from `owner` into this contract and recording bounded recipient allocations.
    pub fn create_batch(
        env: Env,
        owner: Address,
        token: Address,
        recipients: Vec<Address>,
        amounts: Vec<i128>,
        expiry_timestamp: u64,
        label: String,
    ) -> Result<u64, EscrowError> {
        if !env.storage().instance().has(&DataKey::Admin) {
            return Err(EscrowError::NotInitialized);
        }
        owner.require_auth();

        let count = recipients.len();
        if count == 0 {
            return Err(EscrowError::EmptyRecipients);
        }
        if count > MAX_BATCH_RECIPIENTS {
            return Err(EscrowError::BatchLimitExceeded);
        }
        if count != amounts.len() {
            return Err(EscrowError::MismatchedLengths);
        }

        let now = env.ledger().timestamp();
        if expiry_timestamp <= now {
            return Err(EscrowError::InvalidExpiry);
        }

        let mut total_funded: i128 = 0;
        let mut seen: Map<Address, bool> = Map::new(&env);

        for i in 0..count {
            let rec = recipients.get(i).ok_or(EscrowError::MismatchedLengths)?;
            let amt = amounts.get(i).ok_or(EscrowError::MismatchedLengths)?;

            if amt <= 0 {
                return Err(EscrowError::NonPositiveAmount);
            }
            if seen.contains_key(rec.clone()) {
                return Err(EscrowError::DuplicateRecipient);
            }
            seen.set(rec, true);

            total_funded = total_funded
                .checked_add(amt)
                .ok_or(EscrowError::ArithmeticOverflow)?;
        }

        // Pull total allocation from owner into the contract before writing state
        let contract_addr = env.current_contract_address();
        let token_client = token::Client::new(&env, &token);
        token_client.transfer(&owner, &contract_addr, &total_funded);

        let current_count: u64 = env
            .storage()
            .instance()
            .get(&DataKey::BatchCount)
            .unwrap_or(0);
        let batch_id = current_count
            .checked_add(1)
            .ok_or(EscrowError::ArithmeticOverflow)?;
        env.storage().instance().set(&DataKey::BatchCount, &batch_id);

        for i in 0..count {
            let rec = recipients.get(i).ok_or(EscrowError::MismatchedLengths)?;
            let amt = amounts.get(i).ok_or(EscrowError::MismatchedLengths)?;
            let alloc_key = DataKey::Allocation(batch_id, rec);
            env.storage().persistent().set(
                &alloc_key,
                &Allocation {
                    amount: amt,
                    claimed: false,
                },
            );
            env.storage().persistent().extend_ttl(
                &alloc_key,
                PERSISTENT_LIFETIME_THRESHOLD,
                PERSISTENT_BUMP_AMOUNT,
            );
        }

        let batch = EscrowBatch {
            id: batch_id,
            owner: owner.clone(),
            token: token.clone(),
            label,
            total_funded,
            total_claimed: 0,
            total_refunded: 0,
            recipient_count: count,
            claimed_count: 0,
            expiry_timestamp,
            created_at: now,
            released: false,
            refunded: false,
            recipients,
        };

        let batch_key = DataKey::Batch(batch_id);
        env.storage().persistent().set(&batch_key, &batch);
        env.storage().persistent().extend_ttl(
            &batch_key,
            PERSISTENT_LIFETIME_THRESHOLD,
            PERSISTENT_BUMP_AMOUNT,
        );

        BatchCreated {
            batch_id,
            owner,
            token,
            total_funded,
            recipient_count: count,
            expiry_timestamp,
        }
        .publish(&env);

        Ok(batch_id)
    }

    /// Returns metadata and aggregate accounting for a batch.
    pub fn get_batch(env: Env, batch_id: u64) -> Result<EscrowBatch, EscrowError> {
        let key = DataKey::Batch(batch_id);
        let batch: EscrowBatch = env
            .storage()
            .persistent()
            .get(&key)
            .ok_or(EscrowError::BatchNotFound)?;
        env.storage().persistent().extend_ttl(
            &key,
            PERSISTENT_LIFETIME_THRESHOLD,
            PERSISTENT_BUMP_AMOUNT,
        );
        Ok(batch)
    }

    /// Returns a single recipient's allocation and claim status in O(1).
    pub fn get_allocation(
        env: Env,
        batch_id: u64,
        recipient: Address,
    ) -> Result<Allocation, EscrowError> {
        let key = DataKey::Allocation(batch_id, recipient);
        env.storage()
            .persistent()
            .get(&key)
            .ok_or(EscrowError::RecipientNotInBatch)
    }

    /// Returns per-recipient allocation & claim status for bounded UI inspection.
    pub fn get_recipient_statuses(
        env: Env,
        batch_id: u64,
    ) -> Result<Vec<RecipientStatus>, EscrowError> {
        let batch = Self::get_batch(env.clone(), batch_id)?;
        let mut statuses: Vec<RecipientStatus> = Vec::new(&env);
        for rec in batch.recipients.iter() {
            let alloc: Allocation = env
                .storage()
                .persistent()
                .get(&DataKey::Allocation(batch_id, rec.clone()))
                .ok_or(EscrowError::RecipientNotInBatch)?;
            statuses.push_back(RecipientStatus {
                recipient: rec,
                amount: alloc.amount,
                claimed: alloc.claimed,
            });
        }
        Ok(statuses)
    }

    /// Owner authorizes release of the escrow batch so recipients can claim.
    pub fn release_batch(env: Env, batch_id: u64) -> Result<(), EscrowError> {
        let key = DataKey::Batch(batch_id);
        let mut batch: EscrowBatch = env
            .storage()
            .persistent()
            .get(&key)
            .ok_or(EscrowError::BatchNotFound)?;

        batch.owner.require_auth();

        if batch.refunded {
            return Err(EscrowError::AlreadyRefunded);
        }
        if batch.released {
            return Err(EscrowError::AlreadyReleased);
        }
        if env.ledger().timestamp() > batch.expiry_timestamp {
            return Err(EscrowError::BatchExpired);
        }

        batch.released = true;
        env.storage().persistent().set(&key, &batch);
        env.storage().persistent().extend_ttl(
            &key,
            PERSISTENT_LIFETIME_THRESHOLD,
            PERSISTENT_BUMP_AMOUNT,
        );

        BatchReleased {
            batch_id,
            owner: batch.owner,
        }
        .publish(&env);

        Ok(())
    }

    /// Allows an authorized recipient to claim their exact allocation in O(1).
    pub fn claim(env: Env, batch_id: u64, recipient: Address) -> Result<i128, EscrowError> {
        recipient.require_auth();

        let batch_key = DataKey::Batch(batch_id);
        let mut batch: EscrowBatch = env
            .storage()
            .persistent()
            .get(&batch_key)
            .ok_or(EscrowError::BatchNotFound)?;

        if batch.refunded {
            return Err(EscrowError::AlreadyRefunded);
        }
        if !batch.released {
            return Err(EscrowError::NotReleased);
        }
        if env.ledger().timestamp() > batch.expiry_timestamp {
            return Err(EscrowError::BatchExpired);
        }

        let alloc_key = DataKey::Allocation(batch_id, recipient.clone());
        let mut alloc: Allocation = env
            .storage()
            .persistent()
            .get(&alloc_key)
            .ok_or(EscrowError::RecipientNotInBatch)?;

        if alloc.claimed {
            return Err(EscrowError::AlreadyClaimed);
        }

        let new_claimed = batch
            .total_claimed
            .checked_add(alloc.amount)
            .ok_or(EscrowError::ArithmeticOverflow)?;
        if new_claimed > batch.total_funded {
            return Err(EscrowError::ArithmeticOverflow);
        }

        alloc.claimed = true;
        batch.total_claimed = new_claimed;
        batch.claimed_count = batch
            .claimed_count
            .checked_add(1)
            .ok_or(EscrowError::ArithmeticOverflow)?;

        env.storage().persistent().set(&alloc_key, &alloc);
        env.storage().persistent().extend_ttl(
            &alloc_key,
            PERSISTENT_LIFETIME_THRESHOLD,
            PERSISTENT_BUMP_AMOUNT,
        );

        env.storage().persistent().set(&batch_key, &batch);
        env.storage().persistent().extend_ttl(
            &batch_key,
            PERSISTENT_LIFETIME_THRESHOLD,
            PERSISTENT_BUMP_AMOUNT,
        );

        let token_client = token::Client::new(&env, &batch.token);
        token_client.transfer(&env.current_contract_address(), &recipient, &alloc.amount);

        AllocationClaimed {
            batch_id,
            recipient,
            amount: alloc.amount,
        }
        .publish(&env);

        Ok(alloc.amount)
    }

    /// Refunds any unclaimed remaining balance back to the batch owner after expiry.
    /// Executes in O(1) without looping over recipients.
    pub fn refund_unclaimed(env: Env, batch_id: u64) -> Result<i128, EscrowError> {
        let batch_key = DataKey::Batch(batch_id);
        let mut batch: EscrowBatch = env
            .storage()
            .persistent()
            .get(&batch_key)
            .ok_or(EscrowError::BatchNotFound)?;

        batch.owner.require_auth();

        if batch.refunded {
            return Err(EscrowError::AlreadyRefunded);
        }
        if env.ledger().timestamp() <= batch.expiry_timestamp {
            return Err(EscrowError::NotExpiredYet);
        }

        let remaining = batch
            .total_funded
            .checked_sub(batch.total_claimed)
            .and_then(|v| v.checked_sub(batch.total_refunded))
            .ok_or(EscrowError::ArithmeticOverflow)?;

        if remaining <= 0 {
            return Err(EscrowError::NothingToRefund);
        }

        batch.refunded = true;
        batch.total_refunded = batch
            .total_refunded
            .checked_add(remaining)
            .ok_or(EscrowError::ArithmeticOverflow)?;

        env.storage().persistent().set(&batch_key, &batch);
        env.storage().persistent().extend_ttl(
            &batch_key,
            PERSISTENT_LIFETIME_THRESHOLD,
            PERSISTENT_BUMP_AMOUNT,
        );

        let token_client = token::Client::new(&env, &batch.token);
        token_client.transfer(&env.current_contract_address(), &batch.owner, &remaining);

        BatchRefunded {
            batch_id,
            owner: batch.owner,
            amount: remaining,
        }
        .publish(&env);

        Ok(remaining)
    }
}

mod test;
