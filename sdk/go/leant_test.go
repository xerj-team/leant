package leant

import (
	"strings"
	"testing"
)

func TestEncodeAndDecode(t *testing.T) {
	sc := 9.5
	wire := Encode([]Record{
		{Loc: "svc/auth/jwt.go", Lines: []int{12, 34}, Kind: "fn", Score: &sc, Text: "func Verify() bool {\n\treturn true\n}"},
		{Loc: "svc/auth/rate.go", Lines: []int{8}, Kind: "fn", Text: "const maxReq = 100"},
	}, "verify", "zero-hits", "api | 1.1ms")

	if !strings.Contains(wire, "in svc/auth/\n") {
		t.Fatalf("expected dir factoring, got:\n%s", wire)
	}
	doc := DecodeReader(strings.NewReader(wire))
	if len(doc.Errors) != 0 || len(doc.Records) != 2 {
		t.Fatalf("unexpected decode result: %+v", doc)
	}
	if doc.Records[0].ResolvedLoc != "svc/auth/jwt.go" {
		t.Fatalf("unexpected resolved loc: %s", doc.Records[0].ResolvedLoc)
	}
}

func TestToTextAndToMarkdown(t *testing.T) {
	wire := strings.Join([]string{
		"mode batch | 1 hit",
		"ctx svc/auth/ : JWT verification",
		"in svc/auth/",
		"ok jwt.go:12-15 : fn #9.50",
		" 12\tfunc Verify() bool { return true }",
		"req jwt_valid : enforce exp | by test:jwt_exp",
		"flow rotate : refresh_key | sorry",
	}, "\n")
	txt := ToText(wire)
	for _, want := range []string{
		"Mode: batch, 1 hit",
		"svc/auth/: JWT verification",
		"1. svc/auth/jwt.go (lines 12 to 15, function, score 9.5)",
		"line 12: func Verify() bool { return true }",
		`Requirement "jwt_valid": enforce exp (verified by test "jwt_exp")`,
		`Flow "rotate": refresh_key (unproved: sorry)`,
	} {
		if !strings.Contains(txt, want) {
			t.Fatalf("expected %q in ToText output:\n%s", want, txt)
		}
	}

	md := ToMarkdown(wire)
	for _, want := range []string{
		"### Mode: batch, 1 hit",
		"#### 1. `svc/auth/jwt.go` (lines 12 to 15, function, score 9.5)",
		"```go\nfunc Verify() bool { return true }\n```",
		`- [x] **Requirement** ` + "`jwt_valid`" + `: enforce exp (*verified by test "jwt_exp"*)`,
		`- [ ] **Flow** ` + "`rotate`" + `: refresh_key (*unproved: sorry*)`,
	} {
		if !strings.Contains(md, want) {
			t.Fatalf("expected %q in ToMarkdown output:\n%s", want, md)
		}
	}

	csvWire, err := FromCSV(strings.NewReader("id,region,status,p99_ms\nsvc_1,us-east,healthy,14\nsvc_2,us-east,healthy,17\nsvc_3,us-east,healthy,19\n"))
	if err != nil {
		t.Fatalf("FromCSV error: %v", err)
	}
	csvMd := ToMarkdown(csvWire)
	if !strings.Contains(csvMd, "| id | region | status | p99_ms |") || !strings.Contains(csvMd, "| svc_1 | us-east | healthy | 14 |") {
		t.Fatalf("unexpected CSV markdown:\n%s", csvMd)
	}
}
