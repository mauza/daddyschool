/// <reference path="../pb_data/types.d.ts" />

// Roles: student | teacher | admin.
//  - teacher: reads their school's content + sees/grades their school's students.
//  - admin:   manages schools (+ join/teacher codes) and users.
// Adds users.active (deactivated users can't authenticate) and schools.teacher_code
// (teachers self-enroll with it, like students use join_code).
migrate((app) => {
  // --- users ---------------------------------------------------------------
  const users = app.findCollectionByNameOrId("users");
  const role = users.fields.getByName("role");
  role.values = ["student", "teacher", "admin"];
  users.fields.add(new BoolField({ name: "active", required: false }));
  const usersScope =
    '@request.auth.role = "admin" || (@request.auth.role = "teacher" && school = @request.auth.school) || id = @request.auth.id';
  users.listRule = usersScope;
  users.viewRule = usersScope;
  users.updateRule = '@request.auth.role = "admin" || id = @request.auth.id';
  users.deleteRule = '@request.auth.role = "admin"';
  users.authRule = "active = true";
  // Admins are managers: they can see user emails and set auth fields (password, etc.).
  users.manageRule = '@request.auth.role = "admin"';
  app.save(users);

  // Backfill existing users to active=true so the new authRule doesn't lock anyone out.
  const existing = app.findRecordsByFilter("users", "id != ''", "", 100000, 0);
  for (const u of existing) {
    u.set("active", true);
    app.save(u);
  }

  // --- schools -------------------------------------------------------------
  const schools = app.findCollectionByNameOrId("schools");
  schools.fields.add(new TextField({ name: "teacher_code", required: false, max: 100 }));
  schools.indexes = schools.indexes.concat([
    "CREATE UNIQUE INDEX `idx_schools_teacher_code` ON `schools` (`teacher_code`) WHERE `teacher_code` != ''",
  ]);
  const schoolScope = '@request.auth.role = "admin" || id = @request.auth.school';
  schools.listRule = schoolScope;
  schools.viewRule = schoolScope;
  schools.createRule = '@request.auth.role = "admin"';
  schools.updateRule = '@request.auth.role = "admin"';
  schools.deleteRule = '@request.auth.role = "admin"';
  app.save(schools);

  // --- content reads (admin: all; teacher: their curriculum; student: published) ---
  const setRead = (name, expr) => {
    const c = app.findCollectionByNameOrId(name);
    c.listRule = expr;
    c.viewRule = expr;
    app.save(c);
  };
  setRead("curricula", '@request.auth.role = "admin" || id = @request.auth.school.curriculum');
  setRead("subjects", '@request.auth.role = "admin" || curriculum = @request.auth.school.curriculum');
  const lessonLike =
    '@request.auth.role = "admin" || (@request.auth.role = "teacher" && curriculum = @request.auth.school.curriculum) || (published = true && curriculum = @request.auth.school.curriculum)';
  setRead("lessons", lessonLike);
  setRead("assignments", lessonLike);
  setRead("quizzes", lessonLike);
  setRead(
    "questions",
    '@request.auth.role = "admin" || (@request.auth.role = "teacher" && quiz.curriculum = @request.auth.school.curriculum) || (quiz.published = true && quiz.curriculum = @request.auth.school.curriculum)'
  );

  // --- runtime: own, or same-school staff (teacher/admin) ---
  const ownOrStaff =
    '@request.auth.role = "admin" || (@request.auth.role = "teacher" && student.school = @request.auth.school) || student = @request.auth.id';
  for (const name of ["lesson_progress", "quiz_attempts"]) {
    const c = app.findCollectionByNameOrId(name);
    c.listRule = ownOrStaff;
    c.viewRule = ownOrStaff;
    app.save(c);
  }
  const sub = app.findCollectionByNameOrId("submissions");
  sub.listRule = ownOrStaff;
  sub.viewRule = ownOrStaff;
  sub.updateRule =
    '@request.auth.role = "admin" || (@request.auth.role = "teacher" && student.school = @request.auth.school)';
  app.save(sub);
}, (app) => {
  const users = app.findCollectionByNameOrId("users");
  const role = users.fields.getByName("role");
  role.values = ["student", "teacher"];
  users.fields.removeByName("active");
  users.authRule = "";
  users.deleteRule = '@request.auth.role = "teacher"';
  app.save(users);

  const schools = app.findCollectionByNameOrId("schools");
  schools.fields.removeByName("teacher_code");
  schools.createRule = null;
  schools.updateRule = null;
  schools.deleteRule = null;
  app.save(schools);
});
