package main

import (
	"strings"
	"testing"
)

func valid() *Content {
	return &Content{
		Curricula: []Curriculum{{Key: "c1", Name: "C1"}},
		Schools:   []School{{Key: "s1", Name: "S1", Curriculum: "c1", JoinCode: "JOIN", TeacherCode: "TEACH"}},
		Subjects:  []Subject{{Key: "sub1", Curriculum: "c1", Name: "Sub"}},
		Lessons:   []Lesson{{Key: "l1", Curriculum: "c1", Subject: "sub1", Title: "L"}},
		Quizzes: []Quiz{{Key: "q1", Curriculum: "c1", Lesson: "l1", Title: "Q", Questions: []Question{
			{Key: "a", Type: "multiple_choice", Prompt: "p", Choices: []string{"x", "y"}, Correct: "x"},
			{Key: "b", Type: "true_false", Prompt: "p", Correct: true},
			{Key: "c", Type: "short_answer", Prompt: "p", Correct: []interface{}{"yes"}},
			{Key: "d", Type: "multi_select", Prompt: "p", Choices: []string{"x", "y", "z"}, Correct: []interface{}{"x", "y"}},
		}}},
	}
}

func TestValidateOK(t *testing.T) {
	if err := valid().Validate(t.TempDir()); err != nil {
		t.Fatalf("expected valid content, got: %v", err)
	}
}

func TestValidateCatches(t *testing.T) {
	cases := map[string]func(*Content){
		"dangling curriculum": func(c *Content) { c.Schools[0].Curriculum = "nope" },
		"missing join_code":   func(c *Content) { c.Schools[0].JoinCode = "" },
		"duplicate code":      func(c *Content) { c.Schools[0].TeacherCode = "JOIN" }, // same as its join_code
		"bad question type":   func(c *Content) { c.Quizzes[0].Questions[0].Type = "essay" },
		"mc correct not choice": func(c *Content) { c.Quizzes[0].Questions[0].Correct = "zzz" },
		"true_false not bool": func(c *Content) { c.Quizzes[0].Questions[1].Correct = "true" },
		"dangling lesson":     func(c *Content) { c.Quizzes[0].Lesson = "ghost" },
		"dup curriculum key":  func(c *Content) { c.Curricula = append(c.Curricula, Curriculum{Key: "c1", Name: "dup"}) },
	}
	for name, mutate := range cases {
		t.Run(name, func(t *testing.T) {
			c := valid()
			mutate(c)
			if err := c.Validate(t.TempDir()); err == nil {
				t.Fatalf("expected validation error for %q, got nil", name)
			}
		})
	}
}

func TestValidateMissingAttachment(t *testing.T) {
	c := valid()
	c.Lessons[0].Attachments = []string{"files/nope.pdf"}
	err := c.Validate(t.TempDir())
	if err == nil || !strings.Contains(err.Error(), "missing attachment") {
		t.Fatalf("expected missing-attachment error, got: %v", err)
	}
}
