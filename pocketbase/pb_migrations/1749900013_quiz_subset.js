/// <reference path="../pb_data/types.d.ts" />

// quizzes.questions_per_attempt: how many questions to draw (at random) from the
// quiz's pool on each attempt. 0 (or >= pool size) means "use all".
migrate((app) => {
  const q = app.findCollectionByNameOrId("quizzes");
  q.fields.add(new NumberField({ name: "questions_per_attempt", required: false, min: 0 }));
  app.save(q);
}, (app) => {
  const q = app.findCollectionByNameOrId("quizzes");
  q.fields.removeByName("questions_per_attempt");
  app.save(q);
});
