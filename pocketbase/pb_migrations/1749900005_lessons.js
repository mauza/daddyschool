/// <reference path="../pb_data/types.d.ts" />

// lessons — the content a student reads. Scoped to a curriculum (+ optional subject).
migrate((app) => {
  const curricula = app.findCollectionByNameOrId("curricula");
  const subjects = app.findCollectionByNameOrId("subjects");

  const collection = new Collection({ type: "base", name: "lessons" });
  collection.fields.add(new TextField({ name: "key", required: true, max: 150 }));
  collection.fields.add(new RelationField({
    name: "curriculum", required: true, maxSelect: 1, collectionId: curricula.id, cascadeDelete: true,
  }));
  collection.fields.add(new RelationField({
    name: "subject", required: false, maxSelect: 1, collectionId: subjects.id, cascadeDelete: false,
  }));
  collection.fields.add(new TextField({ name: "title", required: true, max: 300 }));
  collection.fields.add(new EditorField({ name: "body", required: false }));
  collection.fields.add(new FileField({ name: "attachments", required: false, maxSelect: 20, maxSize: 52428800 }));
  collection.fields.add(new NumberField({ name: "sort", required: false }));
  collection.fields.add(new BoolField({ name: "published", required: false }));
  collection.indexes = [
    "CREATE UNIQUE INDEX `idx_lessons_key` ON `lessons` (`key`)",
  ];
  collection.listRule = '@request.auth.id != "" && (@request.auth.role = "teacher" || (published = true && curriculum = @request.auth.school.curriculum))';
  collection.viewRule = '@request.auth.id != "" && (@request.auth.role = "teacher" || (published = true && curriculum = @request.auth.school.curriculum))';
  collection.createRule = null;
  collection.updateRule = null;
  collection.deleteRule = null;
  app.save(collection);
}, (app) => {
  app.delete(app.findCollectionByNameOrId("lessons"));
});
