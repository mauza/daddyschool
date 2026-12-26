package main

import (
	"bytes"
	"context"
	"encoding/json"
	"go/ast"
	"go/parser"
	"go/token"
	"io"
	"io/fs"
	"net"
	"net/http"
	"os"
	"os/exec"
	"path/filepath"
	"regexp"
	"sort"
	"strings"
	"testing"
	"time"
)

// stripJSCommentsAndStrings blanks out JS line/block comments and string
// literals while preserving newlines so structural checks don't false-positive
// on comments or text inside strings.
func stripJSComments(src string) string {
	var b strings.Builder
	b.Grow(len(src))
	inLine, inBlock := false, false
	var quote byte
	for i := 0; i < len(src); i++ {
		c := src[i]
		next := byte(0)
		if i+1 < len(src) {
			next = src[i+1]
		}
		if inLine {
			if c == '\n' {
				inLine = false
				b.WriteByte('\n')
			}
			continue
		}
		if inBlock {
			if c == '*' && next == '/' {
				inBlock = false
				i++
				b.WriteByte(' ')
			} else if c == '\n' {
				b.WriteByte('\n')
			}
			continue
		}
		if quote != 0 {
			b.WriteByte(c)
			if c == '\\' && i+1 < len(src) {
				i++
				b.WriteByte(src[i])
				continue
			}
			if c == quote {
				quote = 0
			}
			continue
		}
		if c == '/' && next == '/' {
			inLine = true
			i++
			continue
		}
		if c == '/' && next == '*' {
			inBlock = true
			i++
			continue
		}
		if c == '\'' || c == '"' || c == '`' {
			quote = c
			b.WriteByte(c)
			continue
		}
		b.WriteByte(c)
	}
	return b.String()
}

// PocketBase JSVM silently drops fields passed via `new Collection({ fields: [...] })`
// (collections end up with only `id`). Migrations must add fields with
// `collection.fields.add(new XField({...}))` instead.
func TestPocketBaseMigrationsNoConstructorFields(t *testing.T) {
	files, err := filepath.Glob(filepath.Join("..", "pocketbase", "pb_migrations", "*.js"))
	if err != nil {
		t.Fatalf("glob migrations: %v", err)
	}
	if len(files) == 0 {
		t.Fatal("found no PocketBase migration files")
	}
	newCollRe := regexp.MustCompile(`new\s+Collection\s*\(`)
	nonEmptyFieldsRe := regexp.MustCompile(`\bfields\s*:\s*\[\s*[^\]\s]`)

	for _, path := range files {
		raw, err := os.ReadFile(path)
		if err != nil {
			t.Fatalf("read %s: %v", path, err)
		}
		code := stripJSComments(string(raw))
		for _, loc := range newCollRe.FindAllStringIndex(code, -1) {
			// Scan balanced parentheses for the Collection(...) call.
			depth := 0
			end := len(code)
			for i := loc[1] - 1; i < len(code); i++ {
				switch code[i] {
				case '(':
					depth++
				case ')':
					depth--
					if depth == 0 {
						end = i + 1
					}
				}
				if depth == 0 && i >= loc[1] {
					break
				}
			}
			call := code[loc[0]:end]
			if nonEmptyFieldsRe.MatchString(call) {
				t.Errorf("%s passes a non-empty `fields: [...]` array to `new Collection(...)`; "+
					"PocketBase silently ignores constructor fields (collections end up with only `id`). "+
					"Add fields with `collection.fields.add(new XField({...}))` instead.",
					filepath.Base(path))
			}
		}
	}
}

// PocketBase runs each hook handler isolated from the file's top-level scope,
// so any helper declared at file top level throws `<name> is not defined` at
// runtime. Define all helpers inside each handler callback.
func TestPocketBaseHooksDefineHelpersInsideHandlers(t *testing.T) {
	files, err := filepath.Glob(filepath.Join("..", "pocketbase", "pb_hooks", "*.pb.js"))
	if err != nil {
		t.Fatalf("glob pb_hooks: %v", err)
	}
	if len(files) == 0 {
		t.Fatal("found no PocketBase hook files")
	}
	topDeclRe := regexp.MustCompile(`\b(function|const|let|var)\s+([A-Za-z_$][A-Za-z0-9_$]*)`)

	for _, path := range files {
		raw, err := os.ReadFile(path)
		if err != nil {
			t.Fatalf("read %s: %v", path, err)
		}
		code := stripJSComments(string(raw))

		// Extract only top-level (depth 0) statements outside (...) and {...}.
		var topBuf strings.Builder
		braceDepth, parenDepth := 0, 0
		var quote byte
		for i := 0; i < len(code); i++ {
			c := code[i]
			if quote != 0 {
				if c == '\\' && i+1 < len(code) {
					i++
					continue
				}
				if c == quote {
					quote = 0
				}
				continue
			}
			if c == '\'' || c == '"' || c == '`' {
				quote = c
				continue
			}
			if braceDepth == 0 && parenDepth == 0 {
				topBuf.WriteByte(c)
			}
			switch c {
			case '{':
				braceDepth++
			case '}':
				if braceDepth > 0 {
					braceDepth--
				}
			case '(':
				parenDepth++
			case ')':
				if parenDepth > 0 {
					parenDepth--
				}
			}
		}

		for _, m := range topDeclRe.FindAllStringSubmatch(topBuf.String(), -1) {
			t.Errorf("%s declares top-level `%s %s`; PocketBase executes each hook handler isolated from file top-level scope (runtime `ReferenceError: %s is not defined`). Define all helpers inside the hook handler callback.",
				filepath.Base(path), m[1], m[2], m[2])
		}
	}
}

// Answer keys must never reach students: `questions.correct_answer` must stay
// hidden in the final PocketBase schema. Always verified statically across all
// migrations, and verified live against a fresh PocketBase boot whenever a
// local pocketbase binary is available.
func TestCorrectAnswerHiddenInSchema(t *testing.T) {
	files, err := filepath.Glob(filepath.Join("..", "pocketbase", "pb_migrations", "*.js"))
	if err != nil {
		t.Fatalf("glob migrations: %v", err)
	}
	sort.Strings(files)

	// Static check: find the field definition and ensure no migration un-hides it.
	addCorrectRe := regexp.MustCompile(`new\s+\w*Field\s*\(\s*\{[^}]*name\s*:\s*["']correct_answer["'][^}]*\}`)
	hiddenTrueRe := regexp.MustCompile(`\bhidden\s*:\s*true\b`)
	unhideRe := regexp.MustCompile(`correct_answer["']\s*\)[^;\n]*\.hidden\s*=\s*false`)

	foundHidden := false
	for _, path := range files {
		raw, err := os.ReadFile(path)
		if err != nil {
			t.Fatalf("read %s: %v", path, err)
		}
		code := stripJSComments(string(raw))
		// Restrict to the up-migration body (before the down-migration callback).
		upCode := code
		if idx := strings.LastIndex(code, "}, (app)"); idx > 0 {
			upCode = code[:idx]
		}
		for _, match := range addCorrectRe.FindAllString(upCode, -1) {
			if !hiddenTrueRe.MatchString(match) {
				t.Errorf("%s adds `correct_answer` without `hidden: true`; answer keys must stay hidden so students never receive them over the API", filepath.Base(path))
			} else {
				foundHidden = true
			}
		}
		if unhideRe.MatchString(upCode) {
			t.Errorf("%s sets `correct_answer.hidden = false`; answer keys must stay hidden in the final schema", filepath.Base(path))
		}
	}
	if !foundHidden {
		t.Fatal("no migration defines `questions.correct_answer` with `hidden: true`")
	}

	// Live PocketBase schema check when a local binary is present (.pbtest/pocketbase or PATH).
	pbBin := filepath.Join("..", ".pbtest", "pocketbase")
	if _, err := os.Stat(pbBin); err != nil {
		var lookErr error
		pbBin, lookErr = exec.LookPath("pocketbase")
		if lookErr != nil {
			return // Static check above already ran; local binary not available (e.g. CI).
		}
	}

	tmpDir := t.TempDir()
	migDir, err := filepath.Abs(filepath.Join("..", "pocketbase", "pb_migrations"))
	if err != nil {
		t.Fatal(err)
	}
	hooksDir, err := filepath.Abs(filepath.Join("..", "pocketbase", "pb_hooks"))
	if err != nil {
		t.Fatal(err)
	}

	// Pick an unused loopback port.
	ln, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		t.Fatal(err)
	}
	addr := ln.Addr().String()
	_ = ln.Close()

	// Run migrations and create a temporary superuser to inspect the final schema via API.
	if out, err := exec.Command(pbBin, "migrate", "up", "--dir", tmpDir, "--migrationsDir", migDir, "--hooksDir", hooksDir).CombinedOutput(); err != nil {
		t.Fatalf("pocketbase migrate up failed: %v\n%s", err, out)
	}
	const suEmail = "schema-check@test.local"
	const suPass = "schema-check-pass-1234"
	if out, err := exec.Command(pbBin, "superuser", "upsert", suEmail, suPass, "--dir", tmpDir, "--migrationsDir", migDir, "--hooksDir", hooksDir).CombinedOutput(); err != nil {
		t.Fatalf("pocketbase superuser upsert failed: %v\n%s", err, out)
	}

	ctx, cancel := context.WithCancel(context.Background())
	cmd := exec.CommandContext(ctx, pbBin, "serve",
		"--dir", tmpDir,
		"--migrationsDir", migDir,
		"--hooksDir", hooksDir,
		"--http", addr,
	)
	var pbLogs bytes.Buffer
	cmd.Stdout = &pbLogs
	cmd.Stderr = &pbLogs
	if err := cmd.Start(); err != nil {
		cancel()
		t.Fatalf("start pocketbase: %v", err)
	}
	t.Cleanup(func() {
		cancel()
		_ = cmd.Wait()
	})

	baseURL := "http://" + addr
	deadline := time.Now().Add(10 * time.Second)
	ready := false
	for time.Now().Before(deadline) {
		resp, err := http.Get(baseURL + "/api/health")
		if err == nil {
			_ = resp.Body.Close()
			if resp.StatusCode == http.StatusOK {
				ready = true
				break
			}
		}
		time.Sleep(100 * time.Millisecond)
	}
	if !ready {
		t.Fatalf("pocketbase did not become healthy on %s:\n%s", baseURL, pbLogs.String())
	}

	authBody, _ := json.Marshal(map[string]string{"identity": suEmail, "password": suPass})
	resp, err := http.Post(baseURL+"/api/collections/_superusers/auth-with-password", "application/json", bytes.NewReader(authBody))
	if err != nil {
		t.Fatalf("superuser login: %v", err)
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		body, _ := io.ReadAll(resp.Body)
		t.Fatalf("superuser login status %d: %s", resp.StatusCode, body)
	}
	var authRes struct {
		Token string `json:"token"`
	}
	if err := json.NewDecoder(resp.Body).Decode(&authRes); err != nil {
		t.Fatalf("decode auth: %v", err)
	}

	req, _ := http.NewRequest(http.MethodGet, baseURL+"/api/collections/questions", nil)
	req.Header.Set("Authorization", "Bearer "+authRes.Token)
	colResp, err := http.DefaultClient.Do(req)
	if err != nil {
		t.Fatalf("fetch questions schema: %v", err)
	}
	defer colResp.Body.Close()
	if colResp.StatusCode != http.StatusOK {
		body, _ := io.ReadAll(colResp.Body)
		t.Fatalf("GET /api/collections/questions status %d: %s", colResp.StatusCode, body)
	}
	var col struct {
		Fields []struct {
			Name   string `json:"name"`
			Hidden bool   `json:"hidden"`
		} `json:"fields"`
	}
	if err := json.NewDecoder(colResp.Body).Decode(&col); err != nil {
		t.Fatalf("decode questions collection: %v", err)
	}
	var sawField, isHidden bool
	for _, f := range col.Fields {
		if f.Name == "correct_answer" {
			sawField = true
			isHidden = f.Hidden
		}
	}
	if !sawField {
		t.Fatal("final migrated PocketBase `questions` collection is missing `correct_answer` field")
	}
	if !isHidden {
		t.Fatal("final migrated PocketBase `questions.correct_answer` has hidden=false; answer keys must be hidden so students never receive them over the API")
	}
}

// Backend is just PocketBase; Go in this repo is only the `schoolctl` CLI.
// Never introduce a separate Go web server or Go code outside `schoolctl/`.
func TestNoGoWebServerOutsideSchoolctl(t *testing.T) {
	repoRoot := ".."
	err := filepath.WalkDir(repoRoot, func(path string, d fs.DirEntry, err error) error {
		if err != nil {
			return err
		}
		if d.IsDir() {
			switch d.Name() {
			case ".git", "node_modules", ".pbtest", "pb_data", "dist":
				return filepath.SkipDir
			}
			return nil
		}
		rel, err := filepath.Rel(repoRoot, path)
		if err != nil {
			return err
		}
		rel = filepath.ToSlash(rel)
		if (strings.HasSuffix(rel, ".go") || filepath.Base(rel) == "go.mod") && !strings.HasPrefix(rel, "schoolctl/") {
			t.Errorf("found Go file %q outside schoolctl/; backend is just PocketBase — do not introduce a separate Go web server or Go package outside schoolctl/", rel)
		}
		return nil
	})
	if err != nil {
		t.Fatalf("walk repo: %v", err)
	}

	// Ensure schoolctl itself remains a CLI and does not start an HTTP server.
	fset := token.NewFileSet()
	goFiles, err := filepath.Glob("*.go")
	if err != nil {
		t.Fatalf("glob *.go: %v", err)
	}
	serverAPIs := map[string]bool{
		"ListenAndServe":    true,
		"ListenAndServeTLS": true,
		"Serve":             true,
		"Handle":            true,
		"HandleFunc":        true,
		"Server":            true,
	}
	for _, filename := range goFiles {
		if strings.HasSuffix(filename, "_test.go") {
			continue
		}
		file, err := parser.ParseFile(fset, filename, nil, 0)
		if err != nil {
			t.Fatalf("parse %s: %v", filename, err)
		}
		ast.Inspect(file, func(n ast.Node) bool {
			sel, ok := n.(*ast.SelectorExpr)
			if !ok {
				return true
			}
			if pkg, ok := sel.X.(*ast.Ident); ok && pkg.Name == "http" && serverAPIs[sel.Sel.Name] {
				pos := fset.Position(sel.Pos())
				t.Errorf("schoolctl/%s:%d references http.%s; schoolctl is a content CLI, not a Go web server (backend is PocketBase only)", filename, pos.Line, sel.Sel.Name)
			}
			return true
		})
	}
}
