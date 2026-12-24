/**
 * Persian for the game's content and the race itself (src/game: cars, levels, places, paints, upgrades, signs),
 * keyed by the English text in the code. See index.ts.
 *
 * Content keeps its English in the data (levels.ts, userLevels.ts, theme.ts, carData.ts and models/, paints.ts,
 * upgrades.ts), and the screens show it through t(): test/i18n-content.test.ts checks that every name and line of it
 * has its Persian here. Cars, bikes and places go by the names Iranians use, model numbers in Persian digits.
 * Style as in fa-ui.ts: friendly, singular "you" (تو), ی/ک and half-spaces (‌).
 */
const CONTENT: Record<string, string> = {
  // Levels (levels.ts)
  'Jaddeye Shomal': 'جاده‌ی شمال',
  'Tehran': 'تهران',
  'Rasht': 'رشت',
  'Arghavan': 'ارغوان',
  'Isfahan': 'اصفهان',
  'Shiraz': 'شیراز',
  'Deylaman': 'دیلمان',
  'Tokyo': 'توکیو',
  'Rio de Janeiro': 'ریو دو ژانیرو',
  'Dubai': 'دبی',
  'Amazon Rainforest': 'جنگل بارانی آمازون',
  'Sky Islands': 'جزیره‌های آسمانی',

  // Where the levels are, and where the brands come from (levels.ts, carData.ts)
  'Iran': 'ایران',
  'Japan': 'ژاپن',
  'Brazil': 'برزیل',
  'United Arab Emirates': 'امارات متحده‌ی عربی',
  'Above the clouds': 'بالای ابرها',
  'France': 'فرانسه',
  'Germany': 'آلمان',
  'Italy': 'ایتالیا',
  'United Kingdom': 'بریتانیا',

  // What makes each level different (levels.ts). Sky Islands' "Low gravity" is with the players' levels' below.
  'Mountain road': 'جاده‌ی کوهستانی',
  'Smooth highway': 'بزرگراه صاف',
  'Rain, mud and speed bumps': 'باران، گل‌ولای و سرعت‌گیر',
  'Purple trees in bloom': 'ارغوان‌های پرشکوفه',
  'Old stone bridges': 'پل‌های سنگی قدیمی',
  'Flower gardens': 'باغ‌های گل',
  'Climb into the snow': 'سربالایی تا دل برف',
  'Grippy asphalt': 'آسفالت با چسبندگی بالا',
  'Soft sand': 'ماسه‌ی نرم',
  'Long dunes': 'تپه‌های شنی کشیده',
  'Slippery mud': 'گل‌ولای لغزنده',

  // The places a player's level can be in (theme.ts). The cities, and "Mountain road", are above.
  'City at night': 'شهر در شب',
  'Seaside': 'کنار دریا',
  'Desert city': 'شهر صحرایی',
  'Rainforest': 'جنگل بارانی',
  'Sky islands': 'جزیره‌های آسمانی',

  // A player's level's gravity (userLevels.ts)
  'Low': 'کم',
  'Normal': 'عادی',
  'High': 'زیاد',

  // Brands (carData.ts)
  'Toyota': 'تویوتا',
  'Saipa': 'سایپا',
  'Iran Khodro': 'ایران خودرو',
  'Peugeot': 'پژو',
  'Mercedes-Benz': 'مرسدس بنز',
  'BMW': 'بی‌ام‌و',
  'Porsche': 'پورشه',
  'Maserati': 'مازراتی',
  'Bentley': 'بنتلی',
  'Rolls-Royce': 'رولز رویس',
  'Kawasaki': 'کاوازاکی',
  'Honda': 'هوندا',
  'Ducati': 'دوکاتی',
  'Yamaha': 'یاماها',

  // Car models, without the brand (models/*.ts)
  'Corolla': 'کرولا',
  'Corolla Cross Hybrid': 'کرولا کراس هیبرید',
  'RAV4': 'راو ۴',
  'Land Cruiser Prado': 'لندکروزر پرادو',
  'Land Cruiser 300': 'لندکروزر ۳۰۰',
  'Pride 111': 'پراید ۱۱۱',
  'Pride 132': 'پراید ۱۳۲',
  'Tiba 2': 'تیبا ۲',
  'Tiba': 'تیبا',
  'Samand': 'سمند',
  '206': '۲۰۶',
  '405': '۴۰۵',
  'C-Class': 'سی‌کلاس',
  'GLE': 'جی‌ال‌ای',
  'G-Class': 'جی‌کلاس',
  '3 Series': 'سری ۳',
  'X5': 'ایکس ۵',
  'M4 Coupe': 'ام ۴ کوپه',
  'Cayenne': 'کاین',
  '911 Carrera': '۹۱۱ کررا',
  'Grecale': 'گرکاله',
  'MC20': 'ام‌سی ۲۰',
  'Bentayga': 'بنتایگا',
  'Continental GT': 'کانتیننتال جی‌تی',
  'Phantom': 'فانتوم',
  'Cullinan': 'کالینان',

  // Motorcycles (models/bikes.ts)
  'KLX300': 'کی‌ال‌ایکس ۳۰۰',
  'Ninja ZX-10RR': 'نینجا زد‌ایکس ۱۰ آر‌آر',
  'CG125': 'سی‌جی ۱۲۵',
  'CRF300L': 'سی‌آر‌اف ۳۰۰ ال',
  'CBR1000RR-R Fireblade': 'سی‌بی‌آر ۱۰۰۰ آر‌آر-آر فایربلید',
  'Panigale V4 R': 'پانیگاله وی۴ آر',
  'YZF-R1M': 'وای‌زد‌اف آر۱ ام',

  // What kind of vehicle each one is (models/*.ts: segment, and the class name)
  'Sedan': 'سدان',
  'Small sedan': 'سدان کوچک',
  'Family sedan': 'سدان خانوادگی',
  'Sports sedan': 'سدان اسپرت',
  'Hatchback': 'هاچ‌بک',
  'Small hatchback': 'هاچ‌بک کوچک',
  'Crossover': 'کراس‌اوور',
  'Hybrid crossover': 'کراس‌اوور هیبریدی',
  'SUV': 'شاسی‌بلند',
  'Compact SUV': 'شاسی‌بلند کامپکت',
  'Big SUV': 'شاسی‌بلند بزرگ',
  'Sports SUV': 'شاسی‌بلند اسپرت',
  'Performance SUV': 'شاسی‌بلند پرقدرت',
  'Luxury SUV': 'شاسی‌بلند لوکس',
  'Big luxury SUV': 'شاسی‌بلند لوکس بزرگ',
  'Off-roader': 'ماشین آفرود',
  'Sports coupe': 'کوپه‌ی اسپرت',
  'Sports car': 'ماشین اسپرت',
  'Supercar': 'سوپراسپرت',
  'Grand tourer': 'گرند تورر',
  'Limousine': 'لیموزین',
  'Trail bike': 'موتور تریل',
  'Race bike': 'موتور مسابقه‌ای',
  'Street bike': 'موتور شهری',

  // Upgrades (upgrades.ts)
  'Engine': 'موتور',
  'More power and top speed': 'قدرت و سرعت نهایی بیشتر',
  'Tires': 'لاستیک',
  'More grip on steep hills': 'چسبندگی بیشتر در سربالایی‌های تند',
  'Suspension': 'کمک‌فنر',
  'Stronger springs, better air control': 'فنرهای قوی‌تر، کنترل بهتر در هوا',
  'Fuel tank': 'باک بنزین',
  'Drive further on one tank': 'با یک باک، راه بیشتری برو',
  'Body armor': 'زره بدنه',
  'Take more hits before wrecking': 'پیش از داغان شدن، ضربه‌های بیشتری تحمل کن',

  // The garage's bars (upgrades.ts)
  'Speed': 'سرعت',
  'Power': 'قدرت',
  'Grip': 'چسبندگی',
  'Fuel': 'بنزین',
  'Armor': 'زره',

  // Paint finishes (paints.ts)
  'Gloss': 'براق',
  'Classic shiny paint': 'رنگ براق کلاسیک',
  'Metallic': 'متالیک',
  'Fine flakes that sparkle': 'ذره‌های ریزی که برق می‌زنند',
  'Pearl': 'صدفی',
  'Changes colour in the light': 'زیر نور، رنگش عوض می‌شود',
  'Matte': 'مات',
  'Flat and dark, no shine': 'یکدست و تیره، بدون هیچ برقی',
  'Candy': 'کندی',
  'Deep, glowing colour': 'رنگی عمیق و درخشان',
  'Chrome': 'کروم',
  'A mirror you can drive': 'آینه‌ای که می‌توانی برانی',

  // Paint colours (paints.ts)
  'Factory': 'رنگ کارخانه',
  'White': 'سفید',
  'Silver': 'نقره‌ای',
  'Grey': 'خاکستری',
  'Black': 'مشکی',
  'Red': 'قرمز',
  'Maroon': 'زرشکی',
  'Orange': 'نارنجی',
  'Yellow': 'زرد',
  'Lime': 'سبز لیمویی',
  'Green': 'سبز',
  'Teal': 'سبزآبی',
  'Sky blue': 'آبی آسمانی',
  'Blue': 'آبی',
  'Navy': 'سرمه‌ای',
  'Purple': 'بنفش',
  'Pink': 'صورتی',
  'Bronze': 'برنزی',
  'Gold': 'طلایی',

  // Drawn on the road: the start banner and the player's best (art/textures.ts)
  'START': 'شروع',
  'BEST': 'رکورد',

  // Over a pickup as it's taken (scenes/RaceScene.ts)
  'FUEL': 'بنزین',
  'REPAIR': 'تعمیر',

  // Messages during the race (scenes/RaceScene.ts)
  'Test drive: no coins or records': 'رانندگی آزمایشی: بدون سکه و رکورد',
  'Free run from a shared link': 'دور رایگان از لینک',
  'Heavy snow! The road is slippery': 'برف سنگین! جاده لغزنده است',
  "It's starting to snow": 'کم‌کم برف می‌بارد',
  'The snow has stopped': 'برف بند آمد',
  'Downpour! The road is slippery': 'رگبار! جاده لغزنده است',
  'The sun is out': 'هوا آفتابی شد',
  'Heavy damage! Find a toolbox': 'آسیب شدید! یک جعبه‌ابزار پیدا کن',
  'Car repaired!': 'تعمیر شد!',
  'Back on the road!': 'دوباره در جاده!',
  'Low fuel!': 'بنزین کم است!',
  'Challenge: beat {name}!': 'چالش: از {name} جلو بزن!',
  'New record!': 'رکورد جدید!',
  "{n} m to {name}'s record!": '{n} متر تا رکورد {name}!',
  '{n} m to the record (yours)!': '{n} متر تا رکورد جاده (مال خودت)!',
  "{n} m to {name}'s distance!": '{n} متر تا رسیدن به {name}!',
  'Backflip +{bonus}': 'پشتک +{bonus}',
  'Frontflip +{bonus}': 'وارو +{bonus}',
  'Backflip x{flips} +{bonus}': 'پشتک ×{flips} +{bonus}',
  'Frontflip x{flips} +{bonus}': 'وارو ×{flips} +{bonus}',
  'Air time {s}s +{bonus}': 'پرواز {s} ثانیه‌ای +{bonus}',

  // The road gets harder (STAGES in world/track.ts: "<stage> hills ahead")
  'Medium hills ahead': 'تپه‌های متوسط در پیش است',
  'Hard hills ahead': 'تپه‌های سخت در پیش است',
  'Harder hills ahead': 'تپه‌های سخت‌تر در پیش است',
  'Hardest hills ahead': 'سخت‌ترین تپه‌ها در پیش است',
  'Extreme hills ahead': 'تپه‌های نفس‌گیر در پیش است',
};

/**
 * What makes a player's level different (featureOf in userLevels.ts): at most one from each group, in this order,
 * up to three of them joined with commas ("Low gravity, Huge hills, Mud"), or "Rolling hills" when nothing stands
 * out. Every such list is put together here from these, so a level's card can show t(level.feature) for any level.
 */
const LEVEL_TRAITS: [en: string, fa: string][][] = [
  [
    ['Low gravity', 'جاذبه‌ی کم'],
    ['High gravity', 'جاذبه‌ی زیاد'],
  ],
  [
    ['Huge hills', 'تپه‌های غول‌پیکر'],
    ['Low hills', 'تپه‌های کوتاه'],
  ],
  [['Long climb', 'سربالایی طولانی']],
  [['Steep waves', 'شیب‌های تند']],
  [
    ['Very bumpy', 'پر از دست‌انداز'],
    ['Smooth road', 'جاده‌ی صاف'],
  ],
  [['Mud', 'گل‌ولای']],
  [['Bridges', 'پل']],
  [['Speed bumps', 'سرعت‌گیر']],
];

function levelTraitLists(): Record<string, string> {
  const out: Record<string, string> = { 'Rolling hills': 'تپه‌ماهور' };
  const add = (from: number, en: string[], fa: string[]): void => {
    if (en.length > 0) out[en.join(', ')] = fa.join('، ');
    if (en.length === 3) return;
    for (let g = from; g < LEVEL_TRAITS.length; g++) {
      for (const [e, f] of LEVEL_TRAITS[g]) add(g + 1, [...en, e], [...fa, f]);
    }
  };
  add(0, [], []);
  return out;
}

export const FA_GAME: Record<string, string> = { ...CONTENT, ...levelTraitLists() };
