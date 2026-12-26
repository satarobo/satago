import { existsSync } from 'node:fs';
import { writeFile } from 'node:fs/promises';
import { codexPicture, PHOTO_STYLE } from '../lib/growth/image';

// Vẽ ảnh dựng sẵn cho giao diện vào public/img. Ảnh đã có thì bỏ qua. Dùng: npx tsx scripts/make-images.ts
const photo = (scene: string) => `${PHOTO_STYLE}. Scene: ${scene}`;
const diorama = (scene: string) => `beautiful 3D isometric miniature diorama, soft clay render, studio lighting, palette forest green #275e37, leaf green #5d9c43 and warm amber #f4b942, pale mint background, no text, no logos, landscape 16:9. Scene: ${scene}`;
const LIST: Record<string, string> = {
  'home-hero': photo('a Vietnamese teacher and a group of primary pupils with backpacks walking and discovering together along a green countryside path between rice fields, golden morning; subjects on the right half, calm open scenery on the left half'),
  cta: photo('wide view of a Vietnamese family and schoolchildren on a hill looking over a green valley at sunset, seen from behind, lots of open sky'),
  'aud-nha-truong': photo('Vietnamese school principal and two teachers around a table planning a school field trip with a printed timetable and notebooks in a bright school office'),
  'aud-phu-huynh': photo('Vietnamese mother and father helping their 8 year old daughter pack a small backpack at home before a school trip'),
  'aud-an-toan': photo('Vietnamese teacher counting a line of primary pupils wearing sun hats beside a parked bus before departure, calm and orderly'),
  'aud-ve-satago': photo('small team of young Vietnamese educators discussing program ideas at a wooden table with sticky notes and plants in a bright room'),
  'aud-hop-tac': photo('a Vietnamese farm owner and an educator talking and smiling in a vegetable garden, reviewing a notebook together'),
  'aud-lien-he': photo('friendly Vietnamese woman consultant with a headset-free phone call at a desk with bookshelves and green plants behind, warm light'),
  'aud-tu-van': photo('a Vietnamese teacher and a consultant sitting at a cafe table going through a trip schedule on paper'),
  'cat-ngoai-khoa': photo('Vietnamese secondary pupils taking notes at an old temple courtyard with a guide'),
  'cat-stem': photo('Vietnamese pupils about 11 years old building a small wheeled robot together on a classroom table, hands and faces focused'),
  'cat-trai-he': photo('Vietnamese children pitching a small tent together at a summer camp in a pine forest with an adult helper'),
  'cat-giao-vien': photo('a group of Vietnamese adult teachers relaxing and laughing together on a team trip at a beach garden'),
  'cat-su-kien': photo('lively outdoor school discovery day in a Vietnamese schoolyard with activity stations and pupils in small groups'),
  'prog-nong-trai': photo('Vietnamese primary pupils planting seedlings with a farmer at an educational farm'),
  'prog-lang-nghe': photo('a Vietnamese pottery artisan showing two children how to shape a clay pot in a craft village'),
  'prog-bao-tang': photo('Vietnamese pupils looking closely at ancient ceramics in a museum hall with a teacher'),
  'prog-robot-nong-nghiep': photo('Vietnamese teenagers testing a soil moisture sensor with wires in a greenhouse'),
  'prog-cong-nghe': photo('Vietnamese pupils assembling a simple solar panel model outdoors'),
  'prog-tu-lap': photo('Vietnamese children cooking rice and washing vegetables together at an outdoor camp kitchen supervised by an adult'),
  'prog-gan-ket': photo('Vietnamese teachers doing a cooperative rope team-building game on grass'),
  'prog-ngay-hoi': photo('Vietnamese children at a school festival trying a traditional folk game, cheering'),
  'dest-nong-trai': diorama('a small educational farm with vegetable beds, a barn, fish pond and tiny visitors'),
  'dest-lang-nghe': diorama('a Vietnamese craft village with tiled roof workshops, pottery kiln, bamboo and a village gate'),
  'dest-stem': diorama('a STEM discovery space with a robot, solar panels, telescope and work tables'),
  guidego: diorama('a smartphone standing as a guide with a winding route, map pins, compass and small landmarks'),
};
const names = Object.keys(LIST).filter((n) => !existsSync(`public/img/${n}.webp`));
let next = 0, failed = 0;
await Promise.all(Array.from({ length: 4 }, async () => {
  while (next < names.length) {
    const name = names[next++];
    try { await writeFile(`public/img/${name}.webp`, await codexPicture(LIST[name])); console.log('xong', name); }
    catch (e) { failed++; console.log('LỖI', name, (e as Error).message.slice(0, 200)); }
  }
}));
console.log(`Đã vẽ ${names.length - failed}/${names.length} ảnh.`);
