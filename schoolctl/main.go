// Command schoolctl applies declarative DaddySchool content (curricula, schools,
// subjects, lessons, assignments, quizzes) to a PocketBase instance.
//
//	schoolctl apply  [-f content] [--prune] [--dry-run]
//	schoolctl diff   [-f content]
//	schoolctl export [-o content]
//
// Auth comes from the environment:
//
//	POCKETBASE_URL          (default http://127.0.0.1:8090)
//	PB_SUPERUSER_EMAIL
//	PB_SUPERUSER_PASSWORD
package main

import (
	"flag"
	"fmt"
	"os"
)

func main() {
	if len(os.Args) < 2 {
		usage()
		os.Exit(2)
	}
	var err error
	switch os.Args[1] {
	case "apply":
		err = cmdApply(os.Args[2:])
	case "diff":
		err = cmdDiff(os.Args[2:])
	case "export":
		err = cmdExport(os.Args[2:])
	case "create-admin":
		err = cmdCreateAdmin(os.Args[2:])
	case "codes":
		err = cmdCodes(os.Args[2:])
	case "-h", "--help", "help":
		usage()
		return
	default:
		fmt.Fprintf(os.Stderr, "unknown command %q\n\n", os.Args[1])
		usage()
		os.Exit(2)
	}
	if err != nil {
		fmt.Fprintln(os.Stderr, "error: "+err.Error())
		os.Exit(1)
	}
}

func usage() {
	fmt.Fprint(os.Stderr, `schoolctl — declarative content for DaddySchool's PocketBase

Usage:
  schoolctl apply        [-f content] [--prune] [--dry-run]
  schoolctl diff         [-f content]
  schoolctl export       [-o content]
  schoolctl codes        (print each school's private enrollment codes)
  schoolctl create-admin --email <e> --password <p> [--name <n>]

Env:
  POCKETBASE_URL (default http://127.0.0.1:8090), PB_SUPERUSER_EMAIL, PB_SUPERUSER_PASSWORD
`)
}

func connect() (*PB, error) {
	base := os.Getenv("POCKETBASE_URL")
	if base == "" {
		base = "http://127.0.0.1:8090"
	}
	email := os.Getenv("PB_SUPERUSER_EMAIL")
	password := os.Getenv("PB_SUPERUSER_PASSWORD")
	if email == "" || password == "" {
		return nil, fmt.Errorf("set PB_SUPERUSER_EMAIL and PB_SUPERUSER_PASSWORD")
	}
	pb := NewPB(base)
	if err := pb.Authenticate(email, password); err != nil {
		return nil, err
	}
	return pb, nil
}

func loadValidated(dir string) (*Content, error) {
	if _, err := os.Stat(dir); err != nil {
		return nil, fmt.Errorf("content dir %q: %w", dir, err)
	}
	c, err := Load(dir)
	if err != nil {
		return nil, err
	}
	if err := c.Validate(dir); err != nil {
		return nil, err
	}
	return c, nil
}

func cmdApply(args []string) error {
	fs := flag.NewFlagSet("apply", flag.ExitOnError)
	dir := fs.String("f", "content", "content directory")
	prune := fs.Bool("prune", false, "delete managed records no longer declared")
	dryRun := fs.Bool("dry-run", false, "plan only; make no changes")
	fs.Parse(args)

	c, err := loadValidated(*dir)
	if err != nil {
		return err
	}
	pb, err := connect()
	if err != nil {
		return err
	}
	st, err := Reconcile(pb, c, *dir, *prune, *dryRun, true)
	if err != nil {
		return err
	}
	if *dryRun {
		fmt.Printf("plan: %s\n", st)
	} else {
		fmt.Printf("applied: %s\n", st)
	}
	return nil
}

func cmdDiff(args []string) error {
	fs := flag.NewFlagSet("diff", flag.ExitOnError)
	dir := fs.String("f", "content", "content directory")
	prune := fs.Bool("prune", false, "include records that would be pruned")
	fs.Parse(args)

	c, err := loadValidated(*dir)
	if err != nil {
		return err
	}
	pb, err := connect()
	if err != nil {
		return err
	}
	st, err := Reconcile(pb, c, *dir, *prune, true, true)
	if err != nil {
		return err
	}
	fmt.Printf("plan: %s\n", st)
	return nil
}
