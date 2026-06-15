package main

import (
	"encoding/json"
	"fmt"
	"path/filepath"
	"regexp"
	"sort"
	"strconv"
	"strings"
)

// Dependency order: parents before children so relations resolve.
var applyOrder = []string{
	"curricula", "schools", "subjects", "lessons", "assignments", "quizzes", "questions",
}

const attachField = "attachments"

type rel struct{ field, coll, key string }

type ditem struct {
	key    string
	fields map[string]interface{}
	rels   []rel
	attach []string // absolute paths to attachment files (lessons/assignments)
}

type group struct {
	coll  string
	items []ditem
}

func boolOrDefault(p *bool, def bool) bool {
	if p == nil {
		return def
	}
	return *p
}

func normalizeDate(s string) string {
	if s == "" {
		return ""
	}
	if len(s) == 10 { // YYYY-MM-DD -> PocketBase datetime
		return s + " 00:00:00.000Z"
	}
	return s
}

func strList(in []string) []interface{} {
	out := make([]interface{}, 0, len(in))
	for _, s := range in {
		out = append(out, s)
	}
	return out
}

func absPaths(dir string, files []string) []string {
	out := make([]string, 0, len(files))
	for _, f := range files {
		out = append(out, filepath.Join(dir, f))
	}
	return out
}

// buildGroups flattens Content into ordered, per-collection desired items.
func buildGroups(c *Content, dir string) []group {
	var groups []group

	curr := group{coll: "curricula"}
	for _, x := range c.Curricula {
		curr.items = append(curr.items, ditem{key: x.Key, fields: map[string]interface{}{
			"key": x.Key, "name": x.Name, "description": x.Description, "sort": x.Sort,
		}})
	}
	groups = append(groups, curr)

	sch := group{coll: "schools"}
	for _, x := range c.Schools {
		// join_code/teacher_code are deliberately omitted: they are private and
		// generated server-side, so apply must never set or overwrite them.
		sch.items = append(sch.items, ditem{key: x.Key, fields: map[string]interface{}{
			"key": x.Key, "name": x.Name, "description": x.Description,
			"active": boolOrDefault(x.Active, true),
		}, rels: []rel{{"curriculum", "curricula", x.Curriculum}}})
	}
	groups = append(groups, sch)

	sub := group{coll: "subjects"}
	for _, x := range c.Subjects {
		sub.items = append(sub.items, ditem{key: x.Key, fields: map[string]interface{}{
			"key": x.Key, "name": x.Name, "color": x.Color, "icon": x.Icon, "sort": x.Sort,
		}, rels: []rel{{"curriculum", "curricula", x.Curriculum}}})
	}
	groups = append(groups, sub)

	les := group{coll: "lessons"}
	for _, x := range c.Lessons {
		les.items = append(les.items, ditem{key: x.Key, fields: map[string]interface{}{
			"key": x.Key, "title": x.Title, "body": x.Body, "sort": x.Sort, "published": x.Published,
		}, rels: []rel{{"curriculum", "curricula", x.Curriculum}, {"subject", "subjects", x.Subject}},
			attach: absPaths(dir, x.Attachments)})
	}
	groups = append(groups, les)

	asg := group{coll: "assignments"}
	for _, x := range c.Assignments {
		asg.items = append(asg.items, ditem{key: x.Key, fields: map[string]interface{}{
			"key": x.Key, "title": x.Title, "instructions": x.Instructions,
			"due_date": normalizeDate(x.DueDate), "published": x.Published,
		}, rels: []rel{
			{"curriculum", "curricula", x.Curriculum},
			{"lesson", "lessons", x.Lesson},
			{"subject", "subjects", x.Subject},
		}, attach: absPaths(dir, x.Attachments)})
	}
	groups = append(groups, asg)

	qz := group{coll: "quizzes"}
	qn := group{coll: "questions"}
	for _, x := range c.Quizzes {
		qz.items = append(qz.items, ditem{key: x.Key, fields: map[string]interface{}{
			"key": x.Key, "title": x.Title, "description": x.Description,
			"pass_threshold": x.PassThreshold, "questions_per_attempt": x.QuestionsPerAttempt,
			"published": x.Published,
		}, rels: []rel{{"curriculum", "curricula", x.Curriculum}, {"lesson", "lessons", x.Lesson}}})
		for _, q := range x.Questions {
			points := q.Points
			if points == 0 {
				points = 1
			}
			qn.items = append(qn.items, ditem{key: x.Key + ":" + q.Key, fields: map[string]interface{}{
				"key": x.Key + ":" + q.Key, "prompt": q.Prompt, "type": q.Type,
				"choices": strList(q.Choices), "correct_answer": q.Correct,
				"points": points, "explanation": q.Explanation, "sort": q.Sort,
			}, rels: []rel{{"quiz", "quizzes", x.Key}}})
		}
	}
	groups = append(groups, qz, qn)

	return groups
}

func canon(v interface{}) string {
	b, _ := json.Marshal(v)
	return string(b)
}

func toStringMap(m map[string]interface{}) map[string]string {
	out := make(map[string]string, len(m))
	for k, v := range m {
		switch t := v.(type) {
		case string:
			out[k] = t
		case bool:
			out[k] = strconv.FormatBool(t)
		case int:
			out[k] = strconv.Itoa(t)
		case float64:
			out[k] = strconv.FormatFloat(t, 'f', -1, 64)
		default:
			out[k] = canon(v)
		}
	}
	return out
}

// PocketBase stores uploaded files as "{slug}_{random10}.{ext}", where slug is a
// sanitized (lowercased, non-alphanumerics -> "_") form of the source name. To
// compare a stored file to a declared source we (a) strip the random suffix from
// the stored name and (b) sanitize the declared name the same way.
//
// Note: matching is by filename, not content — re-uploading a changed file under
// the same name is treated as unchanged. Rename it (or prune+re-add) to force a
// re-upload.
var pbSuffix = regexp.MustCompile(`_[a-z0-9]{10}(\.[^./]+)?$`)
var nonAlnum = regexp.MustCompile(`[^a-z0-9]+`)

func sanitizeName(path string) string {
	name := filepath.Base(path)
	ext := filepath.Ext(name) // keep original case to trim correctly
	base := strings.ToLower(strings.TrimSuffix(name, ext))
	base = strings.Trim(nonAlnum.ReplaceAllString(base, "_"), "_")
	return base + strings.ToLower(ext)
}

func strippedNames(existing interface{}) []string {
	var out []string
	if list, ok := existing.([]interface{}); ok {
		for _, e := range list {
			if s, ok := e.(string); ok {
				out = append(out, strings.ToLower(pbSuffix.ReplaceAllString(s, "$1")))
			}
		}
	}
	sort.Strings(out)
	return out
}

func desiredBasenames(paths []string) []string {
	out := make([]string, 0, len(paths))
	for _, p := range paths {
		out = append(out, sanitizeName(p))
	}
	sort.Strings(out)
	return out
}

func sameStrings(a, b []string) bool {
	if len(a) != len(b) {
		return false
	}
	for i := range a {
		if a[i] != b[i] {
			return false
		}
	}
	return true
}

// Plan/apply result counters.
type stats struct{ created, updated, unchanged, deleted int }

func (s stats) String() string {
	return fmt.Sprintf("%d created, %d updated, %d unchanged, %d deleted", s.created, s.updated, s.unchanged, s.deleted)
}

// Reconcile applies (or, when dryRun, plans) the desired content against PocketBase.
func Reconcile(pb *PB, c *Content, dir string, prune, dryRun, verbose bool) (stats, error) {
	var st stats
	groups := buildGroups(c, dir)

	keyToID := map[string]map[string]string{} // coll -> key -> id
	desiredKeys := map[string]map[string]bool{}
	existingByColl := map[string][]map[string]interface{}{}

	for _, g := range groups {
		keyToID[g.coll] = map[string]string{}
		desiredKeys[g.coll] = map[string]bool{}

		existing, err := pb.ListRecords(g.coll)
		if err != nil {
			return st, err
		}
		existingByColl[g.coll] = existing
		byKey := map[string]map[string]interface{}{}
		for _, rec := range existing {
			if k, _ := rec["key"].(string); k != "" {
				byKey[k] = rec
				keyToID[g.coll][k] = rec["id"].(string)
			}
		}

		for _, it := range g.items {
			desiredKeys[g.coll][it.key] = true

			payload := map[string]interface{}{}
			for k, v := range it.fields {
				payload[k] = v
			}
			for _, r := range it.rels {
				id := ""
				if r.key != "" {
					id = keyToID[r.coll][r.key]
					if id == "" && !dryRun {
						return st, fmt.Errorf("%s %q references %s %q which has no id yet", g.coll, it.key, r.coll, r.key)
					}
				}
				payload[r.field] = id
			}

			hasAttach := len(it.attach) > 0
			cur, exists := byKey[it.key]

			if !exists {
				if verbose {
					fmt.Printf("  + %s/%s\n", g.coll, it.key)
				}
				st.created++
				if !dryRun {
					var id string
					if hasAttach {
						id, err = pb.CreateRecordMultipart(g.coll, toStringMap(payload), attachField, it.attach)
					} else {
						id, err = pb.CreateRecord(g.coll, payload)
					}
					if err != nil {
						return st, err
					}
					keyToID[g.coll][it.key] = id
				} else {
					keyToID[g.coll][it.key] = "(new)"
				}
				continue
			}

			scalarsChanged := false
			for k, v := range payload {
				if canon(v) != canon(cur[k]) {
					scalarsChanged = true
					break
				}
			}
			attachChanged := false
			if g.coll == "lessons" || g.coll == "assignments" {
				attachChanged = !sameStrings(strippedNames(cur[attachField]), desiredBasenames(it.attach))
			}

			if !scalarsChanged && !attachChanged {
				st.unchanged++
				continue
			}
			if verbose {
				fmt.Printf("  ~ %s/%s\n", g.coll, it.key)
			}
			st.updated++
			if dryRun {
				continue
			}
			id := cur["id"].(string)
			upd := map[string]interface{}{}
			for k, v := range payload {
				upd[k] = v
			}
			if attachChanged {
				upd[attachField] = []string{} // clear before re-uploading
			}
			if err := pb.UpdateRecord(g.coll, id, upd); err != nil {
				return st, err
			}
			if attachChanged && hasAttach {
				if err := pb.UpdateRecordMultipart(g.coll, id, map[string]string{}, attachField, it.attach); err != nil {
					return st, err
				}
			}
		}
	}

	if prune {
		// Reverse order so children are removed before parents.
		for i := len(applyOrder) - 1; i >= 0; i-- {
			coll := applyOrder[i]
			for _, rec := range existingByColl[coll] {
				k, _ := rec["key"].(string)
				if k == "" || desiredKeys[coll][k] {
					continue
				}
				if verbose {
					fmt.Printf("  - %s/%s\n", coll, k)
				}
				st.deleted++
				if !dryRun {
					if err := pb.DeleteRecord(coll, rec["id"].(string)); err != nil {
						return st, err
					}
				}
			}
		}
	}

	return st, nil
}
