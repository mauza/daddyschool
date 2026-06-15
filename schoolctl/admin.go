package main

import (
	"flag"
	"fmt"
)

// cmdCreateAdmin creates an admin user directly (bypassing the join-code signup
// flow, since schoolctl authenticates as the PocketBase superuser). Use it to
// provision the first admin for a fresh instance.
func cmdCreateAdmin(args []string) error {
	fs := flag.NewFlagSet("create-admin", flag.ExitOnError)
	email := fs.String("email", "", "admin email")
	password := fs.String("password", "", "admin password (min 8 chars)")
	name := fs.String("name", "Admin", "display name")
	fs.Parse(args)

	if *email == "" || len(*password) < 8 {
		return fmt.Errorf("--email and --password (at least 8 characters) are required")
	}

	pb, err := connect()
	if err != nil {
		return err
	}
	id, err := pb.CreateRecord("users", map[string]interface{}{
		"email":           *email,
		"password":        *password,
		"passwordConfirm": *password,
		"name":            *name,
		"role":            "admin",
		"active":          true,
		"verified":        true,
	})
	if err != nil {
		return err
	}
	fmt.Printf("created admin user %s (id %s)\n", *email, id)
	return nil
}
