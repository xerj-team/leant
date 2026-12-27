use leant::{decode, encode, from_csv, prefers_leant, prompt_contract, to_markdown, to_text, Record};

#[test]
fn round_trip_and_weak_quartering() {
    let recs = vec![
        Record {
            loc: "services/billing/webhook.rs",
            lines: &[14, 29],
            kind: Some("fn"),
            score: Some(9.8),
            text: Some("pub fn verify() {\n  sig.starts_with(\"sha256=\")\n}"),
            ..Record::new("")
        },
        Record {
            loc: "services/billing/legacy.rs",
            lines: &[4],
            kind: Some("fn"),
            score: Some(2.0),
            text: Some("l1\nl2\nl3\nl4\nl5"),
            ..Record::new("")
        },
    ];
    let wire = encode(&recs, "webhook", "zero-hits", Some("bm25 | 0.9ms"));
    assert!(wire.contains("in services/billing/\n"));
    assert!(wire.contains("ok webhook.rs:14,29 : fn #9.80\n"));

    let doc = decode(&wire);
    assert!(doc.errors.is_empty());
    assert_eq!(doc.records.len(), 2);
    assert_eq!(doc.records[0].resolved_loc, "services/billing/webhook.rs");
    assert_eq!(doc.records[1].passage.len(), 2);
}

#[test]
fn csv_http_and_prompt_contract() {
    let csv = "id,region,status,p99\ninv_1,us-east,past_due,14\ninv_2,us-east,healthy,17\ninv_3,us-east,healthy,20\ninv_4,eu-west,healthy,22\ninv_5,eu-west,healthy,23\ninv_6,eu-west,healthy,24\n";
    let wire = from_csv(csv);
    assert!(wire.contains("sum 6 rows"));
    assert!(wire.contains("cols id\tstatus=healthy\tp99"));
    assert!(wire.contains("in region=us-east"));
    let decoded = decode(&wire);
    assert!(decoded.errors.is_empty());
    assert_eq!(decoded.summaries.len(), 1);
    assert_eq!(decoded.records.len(), 6);
    assert_eq!(decoded.records[0].attrs.get("status").map(String::as_str), Some("past_due"));
    assert_eq!(decoded.records[1].attrs.get("status").map(String::as_str), Some("healthy"));
    assert_eq!(decoded.records[1].attrs.get("region").map(String::as_str), Some("us-east"));
    assert!(prefers_leant(Some("text/vnd.leant, application/json"), None));
    assert!(prefers_leant(Some("text/vnd.leane, application/json"), None));
    assert!(!prefers_leant(Some("application/json"), None));

    let prompt = prompt_contract(
        "surgical fixer",
        &["do not drop const-time check"],
        "Fix verify()",
        &[("src/lib.rs", "pub fn f() {}")],
    );
    assert!(prompt.contains("req task : Fix verify()"));
}

#[test]
fn to_text_and_to_markdown_human_output() {
    let wire = [
        "mode batch | 2 hits",
        "ctx src/auth/ : JWT verification",
        "in src/auth/",
        "ok jwt.rs:42-43 : fn #0.94",
        " 42\tpub fn verify_jwt() {}",
        " 43\tlet ok = true;",
        "no \"verify_ecdsa\" : zero-hits",
        "pitfall Never re-enable HS256",
        "req jwt_valid : check jti blocklist | by test:jwt_revocation",
        "flow refresh : rotate_token | sorry",
    ]
    .join("\n");
    let txt = to_text(&wire);
    assert!(txt.contains("Mode: batch, 2 hits"), "{txt}");
    assert!(txt.contains("src/auth/: JWT verification"), "{txt}");
    assert!(txt.contains("1. src/auth/jwt.rs (lines 42 to 43, function, score 0.94)"), "{txt}");
    assert!(txt.contains("line 42: pub fn verify_jwt() {}"), "{txt}");
    assert!(txt.contains("No results for \"verify_ecdsa\" (reason: zero-hits)"), "{txt}");
    assert!(txt.contains("Never re-enable HS256"), "{txt}");
    assert!(txt.contains("Verification checks (1 verified, 1 unproved):"), "{txt}");
    assert!(txt.contains("Requirement \"jwt_valid\": check jti blocklist (verified by test \"jwt_revocation\")"), "{txt}");
    assert!(txt.contains("Flow \"refresh\": rotate_token (unproved: sorry)"), "{txt}");

    let md = to_markdown(&wire);
    assert!(md.contains("### Mode: batch, 2 hits"), "{md}");
    assert!(md.contains("#### 1. `src/auth/jwt.rs` (lines 42 to 43, function, score 0.94)"), "{md}");
    assert!(md.contains("```rust\npub fn verify_jwt() {}\nlet ok = true;\n```"), "{md}");
    assert!(md.contains("- [x] **Requirement** `jwt_valid`: check jti blocklist (*verified by test \"jwt_revocation\"*)"), "{md}");
    assert!(md.contains("- [ ] **Flow** `refresh`: rotate_token (*unproved: sorry*)"), "{md}");

    let csv_wire = from_csv("id,region,status,p99_ms\nsvc_1,us-east,healthy,14\nsvc_2,us-east,healthy,17\nsvc_3,us-east,healthy,19\nsvc_4,eu-west,degraded,42\nsvc_5,eu-west,healthy,20\nsvc_6,eu-west,healthy,21");
    let tbl_txt = to_text(&csv_wire);
    assert!(tbl_txt.contains("Rows (6):"), "{tbl_txt}");
    assert!(tbl_txt.contains("1. svc_1 (region: us-east, status: healthy, p99_ms: 14)"), "{tbl_txt}");
    assert!(tbl_txt.contains("4. svc_4 (region: eu-west, status: degraded, p99_ms: 42)"), "{tbl_txt}");

    let tbl_md = to_markdown(&csv_wire);
    assert!(tbl_md.contains("| id | region | status | p99_ms |"), "{tbl_md}");
    assert!(tbl_md.contains("| svc_4 | eu-west | degraded | 42 |"), "{tbl_md}");
}
