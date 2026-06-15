package main

import "testing"

func TestSanitizeName(t *testing.T) {
	cases := map[string]string{
		"files/newtons-laws-worksheet.txt": "newtons_laws_worksheet.txt",
		"Forces Lab.PDF":                   "forces_lab.pdf",
		"a--b__c.png":                      "a_b_c.png",
	}
	for in, want := range cases {
		if got := sanitizeName(in); got != want {
			t.Errorf("sanitizeName(%q) = %q, want %q", in, got, want)
		}
	}
}

func TestStrippedNamesMatchesDesired(t *testing.T) {
	// A stored PocketBase filename (sanitized slug + _<10> + ext) should, once
	// stripped, equal the sanitized source basename.
	existing := []interface{}{"newtons_laws_worksheet_7sf1b3raye.txt"}
	got := strippedNames(existing)
	want := desiredBasenames([]string{"files/newtons-laws-worksheet.txt"})
	if !sameStrings(got, want) {
		t.Fatalf("stripped %v != desired %v", got, want)
	}
}

func TestCanonNumberEquality(t *testing.T) {
	// int vs float64 (as JSON returns) must canonicalize equally for change detection.
	if canon(1) != canon(float64(1)) {
		t.Fatalf("canon(1)=%q != canon(1.0)=%q", canon(1), canon(float64(1)))
	}
	if canon(true) == canon("true") {
		t.Fatal("bool true should not equal string 'true'")
	}
}

func TestNormalizeDate(t *testing.T) {
	if got := normalizeDate("2026-09-15"); got != "2026-09-15 00:00:00.000Z" {
		t.Errorf("normalizeDate date-only = %q", got)
	}
	if got := normalizeDate(""); got != "" {
		t.Errorf("normalizeDate empty = %q", got)
	}
}
