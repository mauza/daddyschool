/// <reference path="../pb_data/types.d.ts" />

// Extend the default `users` auth collection:
//  - `role`   : student | teacher (forced to "student" on self-signup by the hook)
//  - `school` : set by the signup hook from the join code, not by the client
// The existing system `name` field is used as the display name; `avatar` already exists.
migrate((app) => {
  const schools = app.findCollectionByNameOrId("schools");
  const users = app.findCollectionByNameOrId("users");

  users.fields.add(new SelectField({
    name: "role",
    required: true,
    maxSelect: 1,
    values: ["student", "teacher"],
  }));
  users.fields.add(new RelationField({
    name: "school",
    required: false,
    maxSelect: 1,
    collectionId: schools.id,
    cascadeDelete: false,
  }));

  // Self-signup is open (createRule ""); the signup hook validates the join code,
  // sets `school`, and forces role=student. A student sees/edits only themselves;
  // teachers manage all. (A Phase 2 hook will also block role/school self-edits.)
  users.listRule = '@request.auth.role = "teacher" || id = @request.auth.id';
  users.viewRule = '@request.auth.role = "teacher" || id = @request.auth.id';
  users.createRule = "";
  users.updateRule = "id = @request.auth.id";
  users.deleteRule = '@request.auth.role = "teacher"';

  app.save(users);
}, (app) => {
  const users = app.findCollectionByNameOrId("users");
  users.fields.removeByName("role");
  users.fields.removeByName("school");
  users.listRule = "id = @request.auth.id";
  users.viewRule = "id = @request.auth.id";
  users.createRule = "";
  users.updateRule = "id = @request.auth.id";
  users.deleteRule = "id = @request.auth.id";
  app.save(users);
});
