import { connectDatabase, disconnectDatabase } from '../config/db';
import { Exam } from '../models/Exam';
import { SystemSettings } from '../models/SystemSettings';

async function run() {
  await connectDatabase();

  const examRes = await Exam.updateMany(
    {},
    {
      $set: {
        'settings.resultVisibility': 'delayed',
        'settings.showScoreAndGrade': false,
        'settings.allowAnswerReview': false,
      },
    }
  );

  const settingsRes = await SystemSettings.updateMany(
    {},
    {
      $set: {
        'examDefaults.resultVisibility': 'delayed',
        'examDefaults.showScoreAndGrade': false,
        'examDefaults.allowAnswerReview': false,
      },
    }
  );

  console.log(
    `Updated exams: ${examRes.modifiedCount}, updated settings: ${settingsRes.modifiedCount}`
  );
  await disconnectDatabase();
}

run().catch(async (err) => {
  console.error(err);
  await disconnectDatabase();
  process.exit(1);
});
