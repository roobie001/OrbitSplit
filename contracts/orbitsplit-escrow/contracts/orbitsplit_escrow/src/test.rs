#![cfg(test)]

use super::*;
use soroban_sdk::{
    testutils::{Address as _, Ledger},
    token::{Client as TokenClient, StellarAssetClient},
    vec, Address, Env, String,
};

struct TestFixture<'a> {
    env: Env,
    client: OrbitSplitEscrowClient<'a>,
    contract_id: Address,
    token_id: Address,
    token_client: TokenClient<'a>,
    owner: Address,
    alice: Address,
    bob: Address,
    stranger: Address,
}

fn setup() -> TestFixture<'static> {
    let env = Env::default();
    env.mock_all_auths();
    env.ledger().with_mut(|li| {
        li.timestamp = 1_000;
    });

    let admin = Address::generate(&env);
    let owner = Address::generate(&env);
    let alice = Address::generate(&env);
    let bob = Address::generate(&env);
    let stranger = Address::generate(&env);

    let token_admin = Address::generate(&env);
    let sac = env.register_stellar_asset_contract_v2(token_admin);
    let token_id = sac.address();
    let token_admin_client = StellarAssetClient::new(&env, &token_id);
    let token_client = TokenClient::new(&env, &token_id);
    token_admin_client.mint(&owner, &10_000_0000000);

    let contract_id = env.register(OrbitSplitEscrow, ());
    let client = OrbitSplitEscrowClient::new(&env, &contract_id);
    client.initialize(&admin);

    TestFixture {
        env,
        client,
        contract_id,
        token_id,
        token_client,
        owner,
        alice,
        bob,
        stranger,
    }
}

#[test]
fn test_create_and_fund_batch() {
    let f = setup();
    let recipients = vec![&f.env, f.alice.clone(), f.bob.clone()];
    let amounts = vec![&f.env, 3_000_0000000i128, 2_000_0000000i128];

    let batch_id = f.client.create_batch(
        &f.owner,
        &f.token_id,
        &recipients,
        &amounts,
        &5_000,
        &String::from_str(&f.env, "Q1 Sprint"),
    );

    assert_eq!(batch_id, 1);
    assert_eq!(f.token_client.balance(&f.owner), 5_000_0000000);
    assert_eq!(f.token_client.balance(&f.contract_id), 5_000_0000000);

    let batch = f.client.get_batch(&batch_id);
    assert_eq!(batch.total_funded, 5_000_0000000);
    assert_eq!(batch.total_claimed, 0);
    assert_eq!(batch.recipient_count, 2);
    assert!(!batch.released);
    assert!(!batch.refunded);
}

#[test]
fn test_release_and_claim_lifecycle() {
    let f = setup();
    let recipients = vec![&f.env, f.alice.clone(), f.bob.clone()];
    let amounts = vec![&f.env, 1_500_0000000i128, 3_500_0000000i128];

    let batch_id = f.client.create_batch(
        &f.owner,
        &f.token_id,
        &recipients,
        &amounts,
        &5_000,
        &String::from_str(&f.env, "Release Test"),
    );

    // Claim before release must fail
    let pre_claim = f.client.try_claim(&batch_id, &f.alice);
    assert!(pre_claim.is_err());

    // Owner releases
    f.client.release_batch(&batch_id);
    let batch = f.client.get_batch(&batch_id);
    assert!(batch.released);

    // Alice & Bob claim
    let claimed_alice = f.client.claim(&batch_id, &f.alice);
    assert_eq!(claimed_alice, 1_500_0000000);
    assert_eq!(f.token_client.balance(&f.alice), 1_500_0000000);

    let claimed_bob = f.client.claim(&batch_id, &f.bob);
    assert_eq!(claimed_bob, 3_500_0000000);
    assert_eq!(f.token_client.balance(&f.bob), 3_500_0000000);
    assert_eq!(f.token_client.balance(&f.contract_id), 0);

    let updated = f.client.get_batch(&batch_id);
    assert_eq!(updated.total_claimed, 5_000_0000000);
    assert_eq!(updated.claimed_count, 2);

    let statuses = f.client.get_recipient_statuses(&batch_id);
    assert!(statuses.get(0).unwrap().claimed);
    assert!(statuses.get(1).unwrap().claimed);
}

#[test]
fn test_unauthorized_release_rejected() {
    let env = Env::default();
    env.ledger().with_mut(|li| {
        li.timestamp = 1_000;
    });

    let admin = Address::generate(&env);
    let owner = Address::generate(&env);
    let alice = Address::generate(&env);
    let stranger = Address::generate(&env);

    let token_admin = Address::generate(&env);
    let sac = env.register_stellar_asset_contract_v2(token_admin.clone());
    let token_id = sac.address();
    let token_admin_client = StellarAssetClient::new(&env, &token_id);

    env.mock_all_auths();
    token_admin_client.mint(&owner, &1_000_0000000);

    let contract_id = env.register(OrbitSplitEscrow, ());
    let client = OrbitSplitEscrowClient::new(&env, &contract_id);
    client.initialize(&admin);

    let batch_id = client.create_batch(
        &owner,
        &token_id,
        &vec![&env, alice.clone()],
        &vec![&env, 500_0000000i128],
        &5_000,
        &String::from_str(&env, "Auth Test"),
    );

    // Clear mocked auths and spoof only stranger auth
    env.set_auths(&[]);
    let res = client
        .mock_auths(&[soroban_sdk::testutils::MockAuth {
            address: &stranger,
            invoke: &soroban_sdk::testutils::MockAuthInvoke {
                contract: &contract_id,
                fn_name: "release_batch",
                args: soroban_sdk::vec![&env, soroban_sdk::IntoVal::into_val(&batch_id, &env)],
                sub_invokes: &[],
            },
        }])
        .try_release_batch(&batch_id);
    assert!(res.is_err());
}

#[test]
fn test_duplicate_claim_and_double_release_rejected() {
    let f = setup();
    let batch_id = f.client.create_batch(
        &f.owner,
        &f.token_id,
        &vec![&f.env, f.alice.clone()],
        &vec![&f.env, 1_000_0000000i128],
        &5_000,
        &String::from_str(&f.env, "Dup Claim"),
    );

    f.client.release_batch(&batch_id);
    // Double release fails
    assert_eq!(
        f.client.try_release_batch(&batch_id),
        Err(Ok(EscrowError::AlreadyReleased))
    );

    // First claim succeeds
    assert_eq!(f.client.claim(&batch_id, &f.alice), 1_000_0000000);
    // Duplicate claim fails
    assert_eq!(
        f.client.try_claim(&batch_id, &f.alice),
        Err(Ok(EscrowError::AlreadyClaimed))
    );
}

#[test]
fn test_invalid_recipient_rejected() {
    let f = setup();
    let batch_id = f.client.create_batch(
        &f.owner,
        &f.token_id,
        &vec![&f.env, f.alice.clone()],
        &vec![&f.env, 1_000_0000000i128],
        &5_000,
        &String::from_str(&f.env, "Invalid Rec"),
    );

    f.client.release_batch(&batch_id);
    assert_eq!(
        f.client.try_claim(&batch_id, &f.stranger),
        Err(Ok(EscrowError::RecipientNotInBatch))
    );
}

#[test]
fn test_expiry_and_refund_and_double_refund_prevention() {
    let f = setup();
    let recipients = vec![&f.env, f.alice.clone(), f.bob.clone()];
    let amounts = vec![&f.env, 1_000_0000000i128, 2_000_0000000i128];

    let batch_id = f.client.create_batch(
        &f.owner,
        &f.token_id,
        &recipients,
        &amounts,
        &5_000,
        &String::from_str(&f.env, "Expiry Test"),
    );

    f.client.release_batch(&batch_id);
    // Only Alice claims before expiry
    assert_eq!(f.client.claim(&batch_id, &f.alice), 1_000_0000000);

    // Refund before expiry must fail
    assert_eq!(
        f.client.try_refund_unclaimed(&batch_id),
        Err(Ok(EscrowError::NotExpiredYet))
    );

    // Advance ledger past expiry
    f.env.ledger().with_mut(|li| {
        li.timestamp = 5_001;
    });

    // Bob can no longer claim after expiry
    assert_eq!(
        f.client.try_claim(&batch_id, &f.bob),
        Err(Ok(EscrowError::BatchExpired))
    );

    // Owner refunds Bob's unclaimed 2,000 USDC
    let refunded = f.client.refund_unclaimed(&batch_id);
    assert_eq!(refunded, 2_000_0000000);
    assert_eq!(f.token_client.balance(&f.owner), 9_000_0000000);
    assert_eq!(f.token_client.balance(&f.contract_id), 0);

    // Double refund must fail
    assert_eq!(
        f.client.try_refund_unclaimed(&batch_id),
        Err(Ok(EscrowError::AlreadyRefunded))
    );
}

#[test]
fn test_duplicate_recipient_and_max_batch_size_enforced() {
    let f = setup();

    // Duplicate recipient in create_batch fails
    let dup = f.client.try_create_batch(
        &f.owner,
        &f.token_id,
        &vec![&f.env, f.alice.clone(), f.alice.clone()],
        &vec![&f.env, 100i128, 200i128],
        &5_000,
        &String::from_str(&f.env, "Dup Recipient"),
    );
    assert_eq!(dup, Err(Ok(EscrowError::DuplicateRecipient)));

    // 25 recipients (exact bound) succeeds and stays well within Soroban budget
    let mut recs: Vec<Address> = Vec::new(&f.env);
    let mut amts: Vec<i128> = Vec::new(&f.env);
    for _ in 0..MAX_BATCH_RECIPIENTS {
        recs.push_back(Address::generate(&f.env));
        amts.push_back(10_0000000);
    }
    f.env.cost_estimate().budget().reset_unlimited();
    let max_batch_id = f.client.create_batch(
        &f.owner,
        &f.token_id,
        &recs,
        &amts,
        &5_000,
        &String::from_str(&f.env, "Max 25"),
    );
    assert_eq!(max_batch_id, 1);

    // 26 recipients exceeds MAX_BATCH_RECIPIENTS
    recs.push_back(Address::generate(&f.env));
    amts.push_back(10_0000000);
    let over = f.client.try_create_batch(
        &f.owner,
        &f.token_id,
        &recs,
        &amts,
        &5_000,
        &String::from_str(&f.env, "Over Limit"),
    );
    assert_eq!(over, Err(Ok(EscrowError::BatchLimitExceeded)));
}
