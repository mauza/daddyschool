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

// schoolctl owns content only (curricula, schools, subjects, lessons,
// assignments, quizzes, questions). People and runtime activity belong to the
// app and must never be reconciled by `apply`.
func TestSchoolctlDoesNotReconcileActivityCollections(t *testing.T) {
	forbidden := map[string]bool{
		"users":           true,
		"quiz_attempts":   true,
		"submissions":     true,
		"lesson_progress": true,
	}
	for _, coll := range applyOrder {
		if forbidden[coll] {
			t.Errorf("applyOrder includes runtime activity collection %q; schoolctl must never reconcile people/activity collections (users, quiz_attempts, submissions, lesson_progress)", coll)
		}
	}
	groups := buildGroups(&Content{
		Schools: []School{{Key: "s1", Name: "Demo", Curriculum: "c1"}},
	}, "")
	for _, g := range groups {
		if forbidden[g.coll] {
			t.Errorf("buildGroups produces runtime activity collection %q; schoolctl owns content only", g.coll)
		}
		if g.coll == "schools" {
			for _, it := range g.items {
				for _, secretField := range []string{"join_code", "teacher_code"} {
					if _, exists := it.fields[secretField]; exists {
						t.Errorf("schools reconcile payload sets %q; enrollment codes are private and server-generated, never managed by schoolctl apply", secretField)
					}
				}
			}
		}
	}
}
