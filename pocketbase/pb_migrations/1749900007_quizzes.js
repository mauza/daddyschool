/// <reference path="../pb_data/types.d.ts" />

// quizzes — a set of questions. Scoped to a curriculum (+ optional lesson).
migrate((app) => {
  const curricula = app.findCollectionByNameOrId("curricula");
  const lessons = app.findCollectionByNameOrId("lessons");

  const collection = new Collection({ type: "base", name: "quizzes" });
  collection.fields.add(new TextField({ name: "key", required: true, max: 150 }));
  collection.fields.add(new RelationField({
    name: "curriculum", required: true, maxSelect: 1, collectionId: curricula.id, cascadeDelete: true,
  }));
  collection.fields.add(new RelationField({
    name: "lesson", required: false, maxSelect: 1, collectionId: lessons.id, cascadeDelete: false,
  }));
  collection.fields.add(new TextField({ name: "title", required: true, max: 300 }));
  collection.fields.add(new EditorField({ name: "description", required: false }));
  collection.fields.add(new NumberField({ name: "pass_threshold", required: false, min: 0, max: 100 }));
  collection.fields.add(new BoolField({ name: "published", required: false }));
  collection.indexes = [
    "CREATE UNIQUE INDEX `idx_quizzes_key` ON `quizzes` (`key`)",
  ];
  collection.listRule = '@request.auth.id != "" && (@request.auth.role = "teacher" || (published = true && curriculum = @request.auth.school.curriculum))';
  collection.viewRule = '@request.auth.id != "" && (@request.auth.role = "teacher" || (published = true && curriculum = @request.auth.school.curriculum))';
  collection.createRule = null;
  collection.updateRule = null;
  collection.deleteRule = null;
  app.save(collection);
}, (app) => {
  app.delete(app.findCollectionByNameOrId("quizzes"));
});
