// Run via OMR_APP_TEST=1 node --experimental-test-module-mocks --test tests/omrLifecycle.test.js in the sibling backend.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import ts from 'typescript';

const require = createRequire(import.meta.url);
function clientModule(file, stubs = {}) {
  const source = fs.readFileSync(new URL('../src/' + file, import.meta.url), 'utf8');
  const code = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      esModuleInterop: true,
    },
  }).outputText;
  const exports = {};
  new Function('exports', 'require', code)(exports, (name) => stubs[name] ?? require(name));
  return exports;
}

export async function exerciseApp({
  root,
  db,
  id,
  omr,
  scanPath,
  geom,
  inkBubblesIntoSvg,
  sharp,
  audit,
  details,
  fixed,
  second,
  clean,
}) {
  const save = (name, content) => {
    if (process.env.OMR_EVIDENCE) fs.writeFileSync(path.join(process.env.OMR_EVIDENCE, name), content);
  };
  for (const file of ['omrScoring', 'omrPixels']) {
    const source = (dir) => fs.readFileSync(new URL(dir + file + '.js', import.meta.url), 'utf8');
    assert.equal(
      source('../src/features/omr/'),
      source('../../SchoolIMS-Backend/services/omr/'),
      file + ' must agree across mobile and server',
    );
  }
  let connected = true;
  async function request(endpoint, body) {
    assert(connected, 'Unexpected HTTP during airplane mode');
    assert(endpoint.startsWith('/omr/'));
    const response = await fetch(root + endpoint.slice(4), {
      method: body ? 'POST' : 'GET',
      headers: { 'content-type': 'application/json' },
      body: body && JSON.stringify(body),
    });
    const json = await response.json();
    assert(response.ok, endpoint + ' ' + JSON.stringify(json).slice(0, 160));
    return json.success && 'data' in json ? json.data : json;
  }

  const { omrService: app } = clientModule('services/omrService.ts', {
    './apiClient': {
      api: {
        get: (url, params) => request(url + (params ? '?' + new URLSearchParams(params) : '')),
        post: request,
      },
    },
    '../config/schoolScope': { SCHOOL_ID: 1 },
    './activeContextStore': { getActiveContextId: async () => 'class-a' },
    './supabaseConfig': {
      supabase: { auth: { getSession: async () => ({ data: { session: { user: { id: 'qa' } } } }) } },
    },
  });
  const storage = new Map(),
    photos = new Map();
  function boot() {
    const dependencies = {
      '@react-native-async-storage/async-storage': {
        getItem: async (k) => storage.get(k),
        setItem: async (k, v) => storage.set(k, v),
        removeItem: async (k) => storage.delete(k),
        getAllKeys: async () => [...storage.keys()],
        multiGet: async (keys) => keys.map((k) => [k, storage.get(k)]),
      },
      '@react-native-community/netinfo': {
        fetch: async () => ({ isConnected: connected }),
        addEventListener: () => () => {},
      },
      'expo-file-system/legacy': {
        documentDirectory: 'file:///qa/',
        EncodingType: { Base64: 'base64' },
        writeAsStringAsync: async (k, v) => photos.set(k, v),
        readAsStringAsync: async (k) => photos.get(k),
        deleteAsync: async (k) => photos.delete(k),
      },
      './omrService': { omrService: app },
    };
    const queue = clientModule('services/omrOfflineQueue.ts', dependencies);
    const offline = clientModule('services/omrOffline.ts', {
      ...dependencies,
      './omrOfflineQueue': queue,
      '../utils/omrQr': clientModule('utils/omrQr.ts'),
      '../features/omr/omrScoring': clientModule('features/omr/omrScoring.js'),
      '../features/omr/omrPixels': clientModule('features/omr/omrPixels.js'),
    });
    return { ...offline, queue: queue.omrOfflineQueue };
  }
  const actor = await app.queueIdentity();
  const english = (await app.getAnswerKey(omr)).data;
  assert.equal(english.status, 'published');
  assert.deepEqual(
    english.questions.map((q) => q.correct_option),
    Array(25).fill('C'),
  );
  const master = await app.scanMasterSheet({ exam_id: omr, image_base64: clean.toString('base64') });
  assert.equal(Object.keys(master.data.detected_key).length, 25);
  const corrected = (await app.getScan(scanPath.split('/').pop())).data;
  assert(corrected.answers[7].is_manually_verified && !corrected.answers[7].is_flagged);
  assert.equal(corrected.answers[7].manual_override_option, 'C');
  assert.equal(Number(corrected.final_score), 9);
  save(
    'q8-audit.json',
    JSON.stringify(
      {
        before: { score: details.total_score, status: details.status, answer: details.answers[7] },
        after: { score: fixed.total_score, status: fixed.status, answer: fixed.answers[7] },
        audit,
      },
      (key, value) => (key === 'evidence_crop' ? undefined : value),
      2,
    ),
  );
  save('q8.jpg', Buffer.from(details.answers[7].evidence_crop.split(',')[1], 'base64'));
  await db.exec(`INSERT INTO exams (id,school_id,results_published,name,academic_year_id) VALUES ('${id(90)}',1,false,'ST-6','${id(11)}');
    INSERT INTO subjects VALUES ('${id(91)}','Hindi',1);
    INSERT INTO exam_subjects (id,school_id,exam_id,max_marks,passing_marks,class_id,class_section_id,is_exam_only,marks_responsibility,subject_id)
    VALUES ('${id(92)}',1,'${id(90)}',25,9,'${id(7)}','${id(8)}',false,'subject_teacher','${id(91)}');`);
  for (let n = 3; n <= 10; n++) {
    await db.exec(`INSERT INTO persons VALUES ('${id(100 + n)}','QA','${n}',1);
      INSERT INTO students VALUES ('${id(200 + n)}',1,'${id(100 + n)}',${n === 8 || n === 9 ? 'null' : "'" + (10000000000 + n) + "'"},null);
      INSERT INTO student_enrollments VALUES ('${id(300 + n)}','${id(200 + n)}',${n},'${id(8)}',1,'active',null,'${id(11)}');`);
  }
  const papers = (await app.getPapers()).data;
  assert.equal(papers.filter((p) => !p.has_omr).length, 1);
  const template = (await app.getTemplates()).data.find((t) => t.code === 'A4_25Q_4OPT_V1');
  const hindi = (
    await app.createExam({
      template_id: template.id,
      exam_subject_id: id(92),
      question_count: 25,
      title: 'ST-6 Hindi',
    })
  ).data;
  const questions = Array.from({ length: 25 }, (_, i) => ({
    question_number: i + 1,
    correct_option: 'ABCD'[i % 4],
  }));
  const saved = (await app.saveAnswerKey({ exam_id: hindi.id, questions, publish_immediately: true })).data;
  assert.equal(saved.status, 'published');
  assert.deepEqual(
    (await app.getAnswerKey(hindi.id)).data.questions.map((q) => q.correct_option),
    questions.map((q) => q.correct_option),
  );
  const first = boot();
  const sheets = {};
  for (const exam of [omr, hindi.id]) {
    const result = await app.getExamPrintHtml(exam, { mode: 'students' });
    assert.equal(result.page_count, 10);
    save(exam === omr ? 'english-sheets.html' : 'hindi-sheets.html', result.html);
    sheets[exam] = result.html.match(/<svg[^]*?<\/svg>/g);
    assert.equal(sheets[exam].length, 10);
    const pack = await first.loadPack(exam, true, actor);
    assert.equal(new Set(pack.roster.map((r) => r.sheet_id)).size, 10);
  }
  console.log(
    'English and Hindi published and reloaded all 25 answers. Each paper printed 10 distinct section A sheets.',
  );
  const pngFor = async (image) => await sharp(image).resize({ width: 1450 }).jpeg({ quality: 88 }).toBuffer();
  const decodeFrame = async (jpeg) => (await sharp(jpeg).png().toBuffer()).toString('base64');
  const answers = Object.fromEntries(questions.map((q) => [q.question_number, q.correct_option]));
  const filled = inkBubblesIntoSvg(sheets[hindi.id][7], geom, { answers });
  const jpeg = await pngFor(Buffer.from(filled));
  const blob = jpeg.toString('base64');
  save('sheet.svg', sheets[hindi.id][7]);
  save('camera-simulation.jpg', jpeg);
  connected = false;
  const restarted = boot();
  assert.equal((await restarted.cachedPapers()).length, 2);
  const pack = await restarted.loadPack(hindi.id, false, actor);
  const preview = restarted.gradeLocal(await decodeFrame(jpeg), pack);
  assert.equal(preview.score, 25);
  assert.equal(preview.roll, 8);
  assert.equal(preview.readings.length, 25);
  const original = await restarted.loadPack(omr, false, actor);
  assert.throws(() => restarted.gradeLocal(Buffer.from(clean).toString('base64'), pack));
  const ambiguous = restarted.gradeLocal(await decodeFrame(await pngFor(second)), original);
  assert.equal(ambiguous.score, 8);
  assert.deepEqual(ambiguous.flags, [8]);
  const entry = await restarted.queue.enqueueScan({ ...preview, omrExamId: hindi.id, imageBase64: blob });
  const reopened = boot();
  const rows = await reopened.queue.pending();
  assert.equal(rows[0].clientScanId, entry.clientScanId);
  assert.equal(await reopened.queue.photo(entry.clientScanId), blob);
  for (const format of ['csv', 'pdf']) {
    const data = reopened.pendingExport(rows, format);
    assert(data.includes(entry.clientScanId));
    save(format === 'csv' ? 'offline.csv' : 'offline-print.html', data);
  }
  console.log(
    'Network disabled. Cached key v1 scored roll 8 with missing admission number 25/25. Q8 double scored 8/25 and flagged Q8. Photo and ID survived module restart.',
  );
  connected = true;
  assert.deepEqual(await reopened.queue.syncQueue(), { synced: 1, failed: 0 });
  assert.equal(photos.size, 0);
  const repeated = await app.batchSyncScans(
    { omr_exam_id: hindi.id, scans: [{ client_scan_id: entry.clientScanId, imageBase64: blob }] },
    actor,
  );
  assert(repeated.data[0].idempotent);
  save('receipt.json', JSON.stringify(repeated.data, null, 2));
  const list = (await app.getScans({ exam_id: hindi.id })).data;
  assert.equal(list.length, 1);
  assert.equal(Number(list[0].final_score), 25);
  const revised = (
    await app.overrideAnswer(list[0].id, {
      question_number: 4,
      new_option: 'BLANK',
      reason: 'QA blank control',
    })
  ).data;
  assert.equal(Number(revised.final_score), 24);
  assert.equal(revised.answers[3].fill_status, 'BLANK');
  const restored = (
    await app.overrideAnswer(list[0].id, {
      question_number: 4,
      new_option: 'D',
      reason: 'QA original confirmed',
    })
  ).data;
  assert.equal(Number(restored.final_score), 25);
  assert.equal(restored.answers[3].fill_status, 'FILLED');
  assert.equal((await app.finalizeExam(hindi.id)).data.marks_posted, 1);
  const mark = (await db.query(`SELECT * FROM marks WHERE exam_subject_id='${id(92)}'`)).rows[0];
  assert.equal(mark.student_enrollment_id, id(308));
  assert.equal(Number(mark.consolidated_marks_obtained), 25);
  console.log(
    'Sync, replay, detail refresh, manual blank and restore, official and consolidated roll 8 mark verified.',
  );
  const checks = [];
  for (const exam of [omr, hindi.id]) {
    const cohort = await reopened.loadPack(exam, true, actor);
    for (let roll = 1; roll <= 10; roll++) {
      if (exam === omr ? roll <= 2 : roll === 8) continue;
      const expected = roll + 10;
      const opts = Object.fromEntries(
        cohort.questions.slice(0, expected).map((q) => [q.question_number, q.correct_option]),
      );
      const image = await pngFor(
        Buffer.from(inkBubblesIntoSvg(sheets[exam][roll - 1], geom, { answers: opts })),
      );
      const local = reopened.gradeLocal(await decodeFrame(image), cohort);
      assert.equal(local.score, expected);
      assert.equal(local.roll, roll);
      const capture = await app.processScan(
        { omr_exam_id: exam, client_scan_id: exam + '-' + roll, imageBase64: image.toString('base64') },
        actor,
      );
      assert.equal(capture.evaluation.totalScore, expected);
      assert.equal(capture.detectedRollNumber, roll);
      assert.equal(capture.status, 'PROCESSED');
    }
    const results = await app.finalizeExam(exam);
    assert.equal(results.data.marks_posted, exam === omr ? 8 : 9);
    const records = (
      await db.query(
        `SELECT se.roll_number, m.marks_obtained,m.consolidated_marks_obtained
      FROM marks m JOIN student_enrollments se ON se.id=m.student_enrollment_id
      WHERE m.exam_subject_id=$1 ORDER BY se.roll_number`,
        [exam === omr ? id(3) : id(92)],
      )
    ).rows;
    assert.equal(records.length, 10);
    for (const [i, r] of records.entries()) {
      assert.equal(r.roll_number, i + 1);
      const expected =
        exam === omr && i === 0
          ? 25
          : exam === omr && i === 1
            ? 9
            : exam === hindi.id && i === 7
              ? 25
              : i + 11;
      assert.equal(Number(r.marks_obtained), expected);
      assert.equal(Number(r.consolidated_marks_obtained), expected);
      checks.push({
        exam: exam === omr ? 'ST-7' : 'ST-6',
        roll: i + 1,
        expected,
        official: r.marks_obtained,
        consolidated: r.consolidated_marks_obtained,
      });
    }
  }
  save('synthetic-mark-checks.json', JSON.stringify(checks, null, 2));
  console.log('PASS · 20/20 synthetic grades posted once to the expected enrollment, in both marks fields.');
}
