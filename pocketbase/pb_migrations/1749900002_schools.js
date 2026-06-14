/// <reference path="../pb_data/types.d.ts" />

// schools — a program you define. Each points at one curriculum and carries a
// private join_code students enter at signup. Owned by `schoolctl`.
migrate((app) => {
  const curricula = app.findCollectionByNameOrId("curricula");

  const collection = new Collection({ type: "base", name: "schools" });
  collection.fields.add(new TextField({ name: "key", required: true, max: 150 }));
  collection.fields.add(new TextField({ name: "name", required: true, max: 200 }));
  collection.fields.add(new EditorField({ name: "description", required: false }));
  collection.fields.add(new RelationField({
    name: "curriculum", required: true, maxSelect: 1, collectionId: curricula.id, cascadeDelete: false,
  }));
  collection.fields.add(new TextField({ name: "join_code", required: true, max: 100 }));
  collection.fields.add(new BoolField({ name: "active", required: false }));
  collection.indexes = [
    "CREATE UNIQUE INDEX `idx_schools_key` ON `schools` (`key`)",
    "CREATE UNIQUE INDEX `idx_schools_join_code` ON `schools` (`join_code`)",
  ];
  // A student may read their own school; teachers read all. The signup hook
  // (superuser) looks up schools by join_code, so students never read by code.
  collection.listRule = '@request.auth.id != "" && (@request.auth.role = "teacher" || id = @request.auth.school)';
  collection.viewRule = '@request.auth.id != "" && (@request.auth.role = "teacher" || id = @request.auth.school)';
  collection.createRule = null;
  collection.updateRule = null;
  collection.deleteRule = null;
  app.save(collection);
}, (app) => {
  app.delete(app.findCollectionByNameOrId("schools"));
});
