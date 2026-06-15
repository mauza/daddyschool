package main

import (
	"fmt"
	"os"
	"path/filepath"
	"sort"
	"strings"

	"gopkg.in/yaml.v3"
)

// Content is the declarative classroom: the union of every YAML/JSON file under the
// content directory. Questions are authored nested under their quiz.
type Content struct {
	Curricula   []Curriculum `yaml:"curricula"`
	Schools     []School     `yaml:"schools"`
	Subjects    []Subject    `yaml:"subjects"`
	Lessons     []Lesson     `yaml:"lessons"`
	Assignments []Assignment `yaml:"assignments"`
	Quizzes     []Quiz       `yaml:"quizzes"`
}

type Curriculum struct {
	Key         string `yaml:"key"`
	Name        string `yaml:"name"`
	Description string `yaml:"description"`
	Sort        int    `yaml:"sort"`
}

type School struct {
	Key         string `yaml:"key"`
	Name        string `yaml:"name"`
	Description string `yaml:"description"`
	Curriculum  string `yaml:"curriculum"`
	JoinCode    string `yaml:"join_code"`
	TeacherCode string `yaml:"teacher_code,omitempty"`
	Active      *bool  `yaml:"active"`
}

type Subject struct {
	Key        string `yaml:"key"`
	Curriculum string `yaml:"curriculum"`
	Name       string `yaml:"name"`
	Color      string `yaml:"color"`
	Icon       string `yaml:"icon"`
	Sort       int    `yaml:"sort"`
}

type Lesson struct {
	Key         string   `yaml:"key"`
	Curriculum  string   `yaml:"curriculum"`
	Subject     string   `yaml:"subject"`
	Title       string   `yaml:"title"`
	Body        string   `yaml:"body"`
	Sort        int      `yaml:"sort"`
	Published   bool     `yaml:"published"`
	Attachments []string `yaml:"attachments,omitempty"`
}

type Assignment struct {
	Key          string   `yaml:"key"`
	Curriculum   string   `yaml:"curriculum"`
	Lesson       string   `yaml:"lesson"`
	Subject      string   `yaml:"subject"`
	Title        string   `yaml:"title"`
	Instructions string   `yaml:"instructions"`
	DueDate      string   `yaml:"due_date"`
	Published    bool     `yaml:"published"`
	Attachments  []string `yaml:"attachments,omitempty"`
}

type Quiz struct {
	Key                 string     `yaml:"key"`
	Curriculum          string     `yaml:"curriculum"`
	Lesson              string     `yaml:"lesson"`
	Title               string     `yaml:"title"`
	Description         string     `yaml:"description"`
	PassThreshold       int        `yaml:"pass_threshold"`
	QuestionsPerAttempt int        `yaml:"questions_per_attempt"`
	Published           bool       `yaml:"published"`
	Questions           []Question `yaml:"questions"`
}

type Question struct {
	Key         string      `yaml:"key"`
	Type        string      `yaml:"type"`
	Prompt      string      `yaml:"prompt"`
	Choices     []string    `yaml:"choices"`
	Correct     interface{} `yaml:"correct"`
	Points      int         `yaml:"points"`
	Explanation string      `yaml:"explanation"`
	Sort        int         `yaml:"sort"`
}

// Load reads and merges every *.yaml/*.yml/*.json file under dir into one Content.
func Load(dir string) (*Content, error) {
	merged := &Content{}
	err := filepath.WalkDir(dir, func(path string, d os.DirEntry, err error) error {
		if err != nil {
			return err
		}
		if d.IsDir() {
			return nil
		}
		ext := strings.ToLower(filepath.Ext(path))
		if ext != ".yaml" && ext != ".yml" && ext != ".json" {
			return nil
		}
		raw, err := os.ReadFile(path)
		if err != nil {
			return err
		}
		var c Content
		// YAML is a superset of JSON, so this parses both.
		if err := yaml.Unmarshal(raw, &c); err != nil {
			return fmt.Errorf("%s: %w", path, err)
		}
		merged.Curricula = append(merged.Curricula, c.Curricula...)
		merged.Schools = append(merged.Schools, c.Schools...)
		merged.Subjects = append(merged.Subjects, c.Subjects...)
		merged.Lessons = append(merged.Lessons, c.Lessons...)
		merged.Assignments = append(merged.Assignments, c.Assignments...)
		merged.Quizzes = append(merged.Quizzes, c.Quizzes...)
		return nil
	})
	if err != nil {
		return nil, err
	}
	return merged, nil
}

var questionTypes = map[string]bool{
	"multiple_choice": true, "multi_select": true, "true_false": true, "short_answer": true,
}

// Validate checks the whole plan before any API call: unique keys, resolvable
// relations, unique join codes, question type/answer consistency, and that every
// referenced attachment file exists under dir.
func (c *Content) Validate(dir string) error {
	var errs []string
	add := func(format string, a ...interface{}) { errs = append(errs, fmt.Sprintf(format, a...)) }

	checkFiles := func(kind, key string, files []string) {
		for _, f := range files {
			if _, err := os.Stat(filepath.Join(dir, f)); err != nil {
				add("%s %q references missing attachment %q", kind, key, f)
			}
		}
	}

	curr := uniqueKeys("curriculum", keysOf(c.Curricula, func(x Curriculum) string { return x.Key }), &errs)
	subj := uniqueKeys("subject", keysOf(c.Subjects, func(x Subject) string { return x.Key }), &errs)
	less := uniqueKeys("lesson", keysOf(c.Lessons, func(x Lesson) string { return x.Key }), &errs)
	uniqueKeys("school", keysOf(c.Schools, func(x School) string { return x.Key }), &errs)
	uniqueKeys("assignment", keysOf(c.Assignments, func(x Assignment) string { return x.Key }), &errs)
	quiz := uniqueKeys("quiz", keysOf(c.Quizzes, func(x Quiz) string { return x.Key }), &errs)

	need := func(kind, key, relKind, relKey string, set map[string]bool) {
		if relKey == "" {
			return
		}
		if !set[relKey] {
			add("%s %q references unknown %s %q", kind, key, relKind, relKey)
		}
	}
	// Every join/teacher code must be unique across all schools, and a single code
	// must not serve two roles (the signup hook would resolve it ambiguously).
	codes := map[string]bool{}
	useCode := func(kind, schoolKey, code string) {
		if code == "" {
			return
		}
		if codes[code] {
			add("code %q is used more than once (%s of school %q)", code, kind, schoolKey)
		}
		codes[code] = true
	}
	for _, s := range c.Schools {
		if s.Key == "" {
			add("a school is missing a key")
		}
		if s.Curriculum == "" {
			add("school %q has no curriculum", s.Key)
		}
		need("school", s.Key, "curriculum", s.Curriculum, curr)
		if s.JoinCode == "" {
			add("school %q has no join_code", s.Key)
		}
		useCode("join_code", s.Key, s.JoinCode)
		useCode("teacher_code", s.Key, s.TeacherCode)
	}
	for _, s := range c.Subjects {
		need("subject", s.Key, "curriculum", s.Curriculum, curr)
	}
	for _, l := range c.Lessons {
		need("lesson", l.Key, "curriculum", l.Curriculum, curr)
		need("lesson", l.Key, "subject", l.Subject, subj)
		checkFiles("lesson", l.Key, l.Attachments)
	}
	for _, a := range c.Assignments {
		need("assignment", a.Key, "curriculum", a.Curriculum, curr)
		need("assignment", a.Key, "lesson", a.Lesson, less)
		need("assignment", a.Key, "subject", a.Subject, subj)
		checkFiles("assignment", a.Key, a.Attachments)
	}
	qkeys := map[string]bool{}
	for _, q := range c.Quizzes {
		need("quiz", q.Key, "curriculum", q.Curriculum, curr)
		need("quiz", q.Key, "lesson", q.Lesson, less)
		for _, qn := range q.Questions {
			fk := q.Key + ":" + qn.Key
			if qn.Key == "" {
				add("quiz %q has a question with no key", q.Key)
			}
			if qkeys[fk] {
				add("duplicate question key %q", fk)
			}
			qkeys[fk] = true
			if err := validateQuestion(q.Key, qn); err != "" {
				add("%s", err)
			}
		}
	}
	_ = quiz

	if len(errs) > 0 {
		sort.Strings(errs)
		return fmt.Errorf("content validation failed:\n  - %s", strings.Join(errs, "\n  - "))
	}
	return nil
}

func validateQuestion(quizKey string, q Question) string {
	ref := fmt.Sprintf("question %q in quiz %q", q.Key, quizKey)
	if !questionTypes[q.Type] {
		return fmt.Sprintf("%s has invalid type %q", ref, q.Type)
	}
	if q.Correct == nil {
		return fmt.Sprintf("%s has no correct answer", ref)
	}
	choiceSet := map[string]bool{}
	for _, ch := range q.Choices {
		choiceSet[ch] = true
	}
	switch q.Type {
	case "multiple_choice":
		s, ok := q.Correct.(string)
		if !ok {
			return fmt.Sprintf("%s: correct must be a single choice string", ref)
		}
		if len(q.Choices) > 0 && !choiceSet[s] {
			return fmt.Sprintf("%s: correct %q is not one of choices", ref, s)
		}
	case "true_false":
		if _, ok := q.Correct.(bool); !ok {
			return fmt.Sprintf("%s: correct must be true or false", ref)
		}
	case "multi_select":
		list, ok := toStringList(q.Correct)
		if !ok || len(list) == 0 {
			return fmt.Sprintf("%s: correct must be a non-empty list of choices", ref)
		}
		for _, v := range list {
			if len(q.Choices) > 0 && !choiceSet[v] {
				return fmt.Sprintf("%s: correct %q is not one of choices", ref, v)
			}
		}
	case "short_answer":
		if s, ok := q.Correct.(string); ok && s != "" {
			return ""
		}
		if list, ok := toStringList(q.Correct); ok && len(list) > 0 {
			return ""
		}
		return fmt.Sprintf("%s: correct must be a string or non-empty list of accepted answers", ref)
	}
	return ""
}

func toStringList(v interface{}) ([]string, bool) {
	switch t := v.(type) {
	case []interface{}:
		out := make([]string, 0, len(t))
		for _, e := range t {
			s, ok := e.(string)
			if !ok {
				return nil, false
			}
			out = append(out, s)
		}
		return out, true
	case []string:
		return t, true
	}
	return nil, false
}

func keysOf[T any](items []T, f func(T) string) []string {
	out := make([]string, len(items))
	for i, it := range items {
		out[i] = f(it)
	}
	return out
}

func uniqueKeys(kind string, keys []string, errs *[]string) map[string]bool {
	set := map[string]bool{}
	for _, k := range keys {
		if k == "" {
			*errs = append(*errs, fmt.Sprintf("a %s is missing its key", kind))
			continue
		}
		if set[k] {
			*errs = append(*errs, fmt.Sprintf("duplicate %s key %q", kind, k))
		}
		set[k] = true
	}
	return set
}
