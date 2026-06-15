package main

import (
	"flag"
	"fmt"
	"os"
	"sort"
	"text/tabwriter"
)

// cmdCodes prints each school's private enrollment codes. The codes are hidden
// fields, so this works only because schoolctl authenticates as the PocketBase
// superuser (the codes are stripped from normal student/teacher/admin API
// responses). This is the CLI counterpart to the admin portal's codes view.
func cmdCodes(args []string) error {
	fs := flag.NewFlagSet("codes", flag.ExitOnError)
	fs.Parse(args)

	pb, err := connect()
	if err != nil {
		return err
	}
	schools, err := pb.ListRecords("schools")
	if err != nil {
		return err
	}
	gs := func(m map[string]interface{}, k string) string { s, _ := m[k].(string); return s }
	gb := func(m map[string]interface{}, k string) bool { b, _ := m[k].(bool); return b }
	sort.Slice(schools, func(i, j int) bool { return gs(schools[i], "name") < gs(schools[j], "name") })

	w := tabwriter.NewWriter(os.Stdout, 0, 2, 2, ' ', 0)
	fmt.Fprintln(w, "KEY\tNAME\tSTUDENT CODE\tTEACHER CODE\tACTIVE")
	for _, s := range schools {
		active := "no"
		if gb(s, "active") {
			active = "yes"
		}
		fmt.Fprintf(w, "%s\t%s\t%s\t%s\t%s\n",
			gs(s, "key"), gs(s, "name"), gs(s, "join_code"), gs(s, "teacher_code"), active)
	}
	return w.Flush()
}
