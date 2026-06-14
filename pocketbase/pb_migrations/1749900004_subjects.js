/// <reference path="../pb_data/types.d.ts" />

// subjects — lightweight grouping of content within a curriculum (Math, Science…).
migrate((app) => {
  const curricula = app.findCollectionByNameOrId("curricula");

  const collection = new Collection({ type: "base", name: "subjects" });
  collection.fields.add(new TextField({ name: "key", required: true, max: 150 }));
  collection.fields.add(new RelationField({
    name: "curriculum", required: true, maxSelect: 1, collectionId: curricula.id, cascadeDelete: true,
  }));
  collection.fields.add(new TextField({ name: "name", required: true, max: 200 }));
  collection.fields.add(new TextField({ name: "color", required: false, max: 20 }));
  collection.fields.add(new TextField({ name: "icon", required: false, max: 100 }));
  collection.fields.add(new NumberField({ name: "sort", required: false }));
  collection.indexes = [
    "CREATE UNIQUE INDEX `idx_subjects_key` ON `subjects` (`key`)",
  ];
  collection.listRule = '@request.auth.id != "" && (@request.auth.role = "teacher" || curriculum = @request.auth.school.curriculum)';
  collection.viewRule = '@request.auth.id != "" && (@request.auth.role = "teacher" || curriculum = @request.auth.school.curriculum)';
  collection.createRule = null;
  collection.updateRule = null;
  collection.deleteRule = null;
  app.save(collection);
}, (app) => {
  app.delete(app.findCollectionByNameOrId("subjects"));
});
