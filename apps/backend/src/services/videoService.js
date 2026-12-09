import fs from 'node:fs/promises';
import path from 'node:path';
import ffmpegPath from 'ffmpeg-static';
import ffmpeg from 'fluent-ffmpeg';

ffmpeg.setFfmpegPath(ffmpegPath);

const ROOT_DIR = path.resolve(process.cwd(), '../..');
const VIDEO_OUTPUT_DIR = path.join(ROOT_DIR, 'assets/videos/generated');

export async function renderReelVideo({ title = 'Tripzee Travel Reel', durationSeconds = 5 }) {
  await fs.mkdir(VIDEO_OUTPUT_DIR, { recursive: true });
  const fileName = `tripzee-reel-${Date.now()}.mp4`;
  const outputPath = path.join(VIDEO_OUTPUT_DIR, fileName);

  // Generates a 1080x1920 H.264/AAC branded dark-navy MP4 Reel ready for overlays/social upload
  await new Promise((resolve, reject) => {
    ffmpeg()
      .input(`color=c=#0E0B1F:s=1080x1920:d=${durationSeconds}`)
      .inputFormat('lavfi')
      .input(`anullsrc=r=44100:cl=stereo`)
      .inputFormat('lavfi')
      .outputOptions([
        '-c:v libx264',
        '-pix_fmt yuv420p',
        '-c:a aac',
        '-shortest',
        '-movflags +faststart'
      ])
      .save(outputPath)
      .on('end', resolve)
      .on('error', reject);
  });

  return {
    filePath: `/assets/videos/generated/${fileName}`,
    absolutePath: outputPath,
    format: '1080x1920',
    codec: 'H.264 / AAC',
    title
  };
}
