package main

import (
	"flag"
	"fmt"
	"os"
	"path/filepath"
	"strings"

	"gopkg.in/yaml.v3"
)

// cmdExport dumps the current PocketBase content back to a single YAML file —
// useful for bootstrapping content/ from a hand-edited instance, or as a backup.
func cmdExport(args []string) error {
	fs := flag.NewFlagSet("export", flag.ExitOnError)
	dir := fs.String("o", "content", "output directory")
	fs.Parse(args)

	pb, err := connect()
	if err != nil {
		return err
	}

	fetch := func(coll string) ([]map[string]interface{}, map[string]string, error) {
		recs, err := pb.ListRecords(coll)
		if err != nil {
			return nil, nil, err
		}
		idToKey := map[string]string{}
		for _, r := range recs {
			id, _ := r["id"].(string)
			key, _ := r["key"].(string)
			idToKey[id] = key
		}
		return recs, idToKey, nil
	}

	curRecs, curKey, err := fetch("curricula")
	if err != nil {
		return err
	}
	schRecs, _, err := fetch("schools")
	if err != nil {
		return err
	}
	subRecs, subKey, err := fetch("subjects")
	if err != nil {
		return err
	}
	lesRecs, lesKey, err := fetch("lessons")
	if err != nil {
		return err
	}
	asgRecs, _, err := fetch("assignments")
	if err != nil {
		return err
	}
	qzRecs, qzKey, err := fetch("quizzes")
	if err != nil {
		return err
	}
	qnRecs, _, err := fetch("questions")
	if err != nil {
		return err
	}

	gs := func(m map[string]interface{}, k string) string { s, _ := m[k].(string); return s }
	gi := func(m map[string]interface{}, k string) int {
		if f, ok := m[k].(float64); ok {
			return int(f)
		}
		return 0
	}
	gb := func(m map[string]interface{}, k string) bool { b, _ := m[k].(bool); return b }

	c := &Content{}
	for _, r := range curRecs {
		c.Curricula = append(c.Curricula, Curriculum{Key: gs(r, "key"), Name: gs(r, "name"), Description: gs(r, "description"), Sort: gi(r, "sort")})
	}
	for _, r := range schRecs {
		active := gb(r, "active")
		// Enrollment codes are private and never round-tripped into YAML.
		c.Schools = append(c.Schools, School{Key: gs(r, "key"), Name: gs(r, "name"), Description: gs(r, "description"),
			Curriculum: curKey[gs(r, "curriculum")], Active: &active})
	}
	for _, r := range subRecs {
		c.Subjects = append(c.Subjects, Subject{Key: gs(r, "key"), Curriculum: curKey[gs(r, "curriculum")],
			Name: gs(r, "name"), Color: gs(r, "color"), Icon: gs(r, "icon"), Sort: gi(r, "sort")})
	}
	for _, r := range lesRecs {
		c.Lessons = append(c.Lessons, Lesson{Key: gs(r, "key"), Curriculum: curKey[gs(r, "curriculum")],
			Subject: subKey[gs(r, "subject")], Title: gs(r, "title"), Body: gs(r, "body"), Sort: gi(r, "sort"), Published: gb(r, "published")})
	}
	for _, r := range asgRecs {
		c.Assignments = append(c.Assignments, Assignment{Key: gs(r, "key"), Curriculum: curKey[gs(r, "curriculum")],
			Lesson: lesKey[gs(r, "lesson")], Subject: subKey[gs(r, "subject")], Title: gs(r, "title"),
			Instructions: gs(r, "instructions"), DueDate: gs(r, "due_date"), Published: gb(r, "published")})
	}
	quizByKey := map[string]*Quiz{}
	for _, r := range qzRecs {
		q := Quiz{Key: gs(r, "key"), Curriculum: curKey[gs(r, "curriculum")], Lesson: lesKey[gs(r, "lesson")],
			Title: gs(r, "title"), Description: gs(r, "description"), PassThreshold: gi(r, "pass_threshold"),
			QuestionsPerAttempt: gi(r, "questions_per_attempt"), Published: gb(r, "published")}
		c.Quizzes = append(c.Quizzes, q)
		quizByKey[q.Key] = &c.Quizzes[len(c.Quizzes)-1]
	}
	for _, r := range qnRecs {
		qzK := qzKey[gs(r, "quiz")]
		quiz := quizByKey[qzK]
		if quiz == nil {
			continue
		}
		var choices []string
		if list, ok := r["choices"].([]interface{}); ok {
			for _, e := range list {
				if s, ok := e.(string); ok {
					choices = append(choices, s)
				}
			}
		}
		quiz.Questions = append(quiz.Questions, Question{
			Key:         strings.TrimPrefix(gs(r, "key"), qzK+":"),
			Type:        gs(r, "type"),
			Prompt:      gs(r, "prompt"),
			Choices:     choices,
			Correct:     r["correct_answer"],
			Points:      gi(r, "points"),
			Explanation: gs(r, "explanation"),
			Sort:        gi(r, "sort"),
		})
	}

	if err := os.MkdirAll(*dir, 0o755); err != nil {
		return err
	}
	out, err := yaml.Marshal(c)
	if err != nil {
		return err
	}
	path := filepath.Join(*dir, "content.yaml")
	if err := os.WriteFile(path, out, 0o644); err != nil {
		return err
	}
	fmt.Printf("exported to %s\n", path)
	return nil
}
