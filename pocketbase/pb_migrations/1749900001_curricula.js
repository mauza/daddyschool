/// <reference path="../pb_data/types.d.ts" />

// curricula — the body of educational content. Schools point at one of these.
// Owned by `schoolctl` (IaC); identified by the stable unique `key`.
migrate((app) => {
  const collection = new Collection({ type: "base", name: "curricula" });
  collection.fields.add(new TextField({ name: "key", required: true, max: 150 }));
  collection.fields.add(new TextField({ name: "name", required: true, max: 200 }));
  collection.fields.add(new EditorField({ name: "description", required: false }));
  collection.fields.add(new NumberField({ name: "sort", required: false }));
  collection.indexes = [
    "CREATE UNIQUE INDEX `idx_curricula_key` ON `curricula` (`key`)",
  ];
  // Authenticated students read the curriculum their school points at; teachers
  // read all. Writes are superuser/schoolctl only (null).
  collection.listRule = '@request.auth.id != "" && (@request.auth.role = "teacher" || id = @request.auth.school.curriculum)';
  collection.viewRule = '@request.auth.id != "" && (@request.auth.role = "teacher" || id = @request.auth.school.curriculum)';
  collection.createRule = null;
  collection.updateRule = null;
  collection.deleteRule = null;
  app.save(collection);
}, (app) => {
  app.delete(app.findCollectionByNameOrId("curricula"));
});
