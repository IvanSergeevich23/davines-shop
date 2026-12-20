// ES module wrapper for Cloudflare Worker (shares identical dictionary & parser)
const _scope = {};
/**
 * Davines Serbia — Offline Smart Dictionary & Order List Parser
 * Zero external APIs or keys.
 */
(function (global) {
  'use strict';

  const TRANSLIT_MAP = {
    'а': 'a', 'б': 'b', 'в': 'v', 'г': 'g', 'д': 'd', 'е': 'e', 'ё': 'e',
    'ж': 'zh', 'з': 'z', 'и': 'i', 'й': 'y', 'к': 'k', 'л': 'l', 'м': 'm',
    'н': 'n', 'о': 'o', 'п': 'p', 'р': 'r', 'с': 's', 'т': 't', 'у': 'u',
    'ф': 'f', 'х': 'h', 'ц': 'c', 'ч': 'ch', 'ш': 'sh', 'щ': 'sch', 'ъ': '',
    'ы': 'y', 'ь': '', 'э': 'e', 'ю': 'yu', 'я': 'ya',
    'š': 's', 'č': 'c', 'ć': 'c', 'ž': 'z', 'đ': 'dj'
  };

  function translit(str) {
    let out = '';
    for (let i = 0; i < str.length; i++) {
      const ch = str[i];
      out += TRANSLIT_MAP[ch] !== undefined ? TRANSLIT_MAP[ch] : ch;
    }
    return out;
  }

  // Unicode-safe word boundary helper (works for Cyrillic, Serbian diacritics, Latin, digits)
  const BOUNDARY_CLASS = 'a-zа-яёčćšžđ0-9_';
  function wbRe(pattern, flags = 'gi') {
    return new RegExp(`(^|[^${BOUNDARY_CLASS}])(?:${pattern})(?=$|[^${BOUNDARY_CLASS}])`, flags);
  }

  function replaceWord(str, pattern, replacement) {
    return str.replace(wbRe(pattern, 'gi'), `$1 ${replacement} `);
  }

  // Synonym rules: [regex pattern (no outer boundaries), replacement tokens]
  const PHRASE_SYNONYMS = [
    // Dye lines (explicit phrases + masculine "маск" + "краска mask/маска")
    ['вибрахром|vibrachrom|(?:краск[аиу]|тон|оттен[а-яё]*|boja|boje|farba)\\s+(?:маск[аиу]?|maska?)|(?:маск[аиу]?|maska?)\\s+(?:краск[аиу]|тон|оттен[а-яё]*|boja|boje|farba|вибрахром|vibrachrom)', 'maskdye'],
    ['маск(?=\\s+(?:0[.,]\\d{2}|1[02][.,]\\d+|\\d{1,2}[.,]\\d+|\\d{1,2}\\s+\\d{1,2}|[1-9]|10|12)(?=$|\\s|[^a-zа-яёčćšžđ0-9_]))', 'maskdye'],
    ['маск(?!\\s*(?:пудр|порош|бланш|bleach))', 'maskdye'],
    ['вьюшка|вьюшку|вьюшки|вью|вю|view\\s*color|view', 'viewdye'],
    ['презент\\s*тайм|презент|present\\s*time|тпт|tpt', 'tptdye'],
    ['протекшн\\s*провайдер|протекшн|protection\\s*provider|защита\\s*кожи', 'protection provider'],

    // Essential Haircare families & phonetic variants
    ['ноу\\s*ноу|ноуноу|наунау|нуну|ноно|nounou', 'nounou'],
    ['момо|momo', 'momo'],
    ['мелу|милу|melu', 'melu'],
    ['мину|minu', 'minu'],
    ['деде|де\\s*де|dede', 'dede'],
    ['волу|волю|volu', 'volu'],
    ['солу|solu', 'solu'],
    ['лав\\s*к[её]рл|лов\\s*к[её]рл|лаве\\s*керл|к[её]рл|curl|кудр[иейя]|кудряв[ыао][йяех]*|локон[аов]*', 'love curl'],
    ['лав\\s*сму[сз]|лов\\s*сму[сз]|сму[сз]|smooth|гладкост[иь]|разглажива[а-яё]*', 'love smooth'],

    // OI Line
    ['оу\\s*ай|ой|ои|oi', 'oi'],
    ['батер|баттер|батера|баттера|баттер[ауе]?|butter|buter', 'butter'],
    ['ол\\s*ин\\s*ван|олинван|all\\s*in\\s*one', 'all in one milk'],
    ['ликвид\\s*ластер|ластер|люстр|liquid\\s*luster', 'liquid luster'],
    ['суфле|суффле|souffle|sufle', 'souffle'],
    ['для\\s*рук|крем\\s*для\\s*рук|hand', 'hand balm'],
    ['для\\s*душа|гель\\s*для\\s*тела|body', 'body wash'],

    // Heart of Glass & Beautiful Things
    ['харт\\s*оф\\s*гласс|харт\\s*гласс|харт|гласс|heart\\s*of\\s*glass|для\\s*блонд[а-яё]*|блондин[а-яё]*', 'heart of glass'],
    ['шир\\s*глейз|глейз|glaze', 'sheer glaze'],
    ['бондинг\\s*глоу|бондинг|bonding', 'instant bonding glow'],
    ['бьютифул\\s*сингс|бьютифул|beautiful\\s*things', 'beautiful things'],

    // NaturalTech
    ['энерджайзинг|энерджи|energizing|выпаден[а-яё]*', 'energizing'],
    ['реньюинг|ренюинг|омолаж[а-яё]*|renewing', 'renewing'],
    ['нуришинг|наришинг|nourishing', 'nourishing'],
    ['вегетариан[а-яё]*|миракл|miracle|veget[a-z]*', 'vegeterian miracle'],
    ['билд\\s*пак|билдинг\\s*пак|building\\s*pak|pak', 'hair building pak'],
    ['кератин[а-яё]*|keratin', 'keratin'],
    ['силер|sealer', 'sealer'],
    ['пурифайинг|пьюрифайинг|purifying|purifyng|перхот[а-яё]*', 'purifyng'],
    ['ребалансинг|rebalancing|жирн[а-яё]*', 'rebalancing'],
    ['велбиинг|уэллбиинг|wellbeing', 'wellbeing'],
    ['детоксифайинг|детокс|detoxifying|detox', 'detoxifying'],
    ['калминг|calming|успокаив[а-яё]*|чувствительн[а-яё]*', 'calming'],
    ['реплампинг|плампинг|replumping|филлер|filler|уплотн[а-яё]*', 'replumping'],
    ['элевейтинг|elevating|глина\\s*для\\s*кож[а-яё]*|supercleanser', 'elevating'],
    ['суперактив[а-яё]*|superactiv[a-z]*|ампул[а-яё]*|лосьон[а-яё]*|lotion', 'superactiv lotion'],
    ['тейлоринг|tailoring', 'tailoring'],
    ['бустер[а-яё]*|booster', 'booster'],

    // Alchemic
    ['алхимик|альхимик|alchemic|оттеночн[а-яё]*', 'alchemic'],
    ['сильвер|серебр[а-яё]*|фиолетов[а-яё]*|от\\s*желтизн[а-яё]*|silver', 'silver'],
    ['шоколад[а-яё]*|chocolate', 'chocolate'],
    ['медный|медь|коппер|copper|rame', 'copper'],
    ['красный|красн[а-яё]*|ред|red|roso', 'red'],
    ['золот[а-яё]*|голд[а-яё]*|golden', 'golden'],
    ['табак[а-яё]*|tabacco|tobacco', 'tabacco'],
    ['коралл[а-яё]*|coral', 'coral'],
    ['тил|бирюз[а-яё]*|teal', 'teal'],
    ['марин\\s*блю|синий|синяя|marine\\s*blue', 'marine blue'],

    // More Inside (Styling)
    ['море\\s*инсайд|мор\\s*инсайд|more\\s*inside|стайлинг', 'moreinside'],
    ['ойл\\s*нон\\s*ойл|нон\\s*ойл|oil\\s*non\\s*oil', 'oil non oil'],
    ['морская\\s*соль|морской\\s*спрей|солевой\\s*спрей|sea\\s*salt', 'sea salt spray'],
    ['сухой\\s*шампунь|сухим\\s*шампун[а-яё]*|dry\\s*shampoo', 'dry shampoo'],
    ['пудра\\s*для\\s*об[ъь]?[её]ма|текстур[а-яё]*\\s*пудр[а-яё]*|даст|dust', 'texturizing dust'],
    ['праймер|блоу\\s*драй|термозащита\\s*праймер|primer|blow\\s*dry', 'blow dry primer'],
    ['лак\\s*экстра\\s*сильн[а-яё]*|экстра\\s*стронг|extra\\s*strong', 'extra strong hairspray'],
    ['лак\\s*сильн[а-яё]*|стронг\\s*лак|strong\\s*hairspray', 'strong hairspray'],
    ['лак\\s*средн[а-яё]*|мидиум\\s*лак|medium\\s*hairspray|lacca', 'midium hairspray'],
    ['невидимый\\s*спрей|лак\\s*без\\s*газа|ноу\\s*газ|no\\s*gasspray', 'invisible no gasspray'],
    ['лак\\s+для\\s+волос|лак', 'hairspray'],
    ['мусс\\s*об[ъь]?[её]м|пенка\\s*для\\s*об[ъь]?[её]ма|mousse\\s*volume', 'mousse volume'],
    ['увлажн[а-яё]*\\s*мусс|moisturizing\\s*mousse', 'moisturizing mousse'],
    ['мусс|пенка', 'mousse'],
    ['сухой\\s*воск\\s*спрей|воск\\s*спрей|dry\\s*wax\\s*spray', 'dry wax spray'],
    ['блестящ[а-яё]*\\s*воск|шайн\\s*вакс|shine\\s*wax', 'shine wax'],
    ['сухой\\s*воск|strong\\s*dry\\s*wax', 'strong dry wax'],
    ['воск|wax', 'wax'],
    ['шиммер[а-яё]*|мерцающ[а-яё]*|shimmering', 'shimmering mist'],
    ['глина|моделирующ[а-яё]*\\s*глина|clay', 'moulding clay'],
    ['помада|pomade', 'forming pomade'],
    ['паста|плиабл|pliable|paste', 'pliable paste'],

    // Circle Chronicles, SU, Liquid Spell, Authentic, Pasta & Love
    ['серкл|сиркл|круг|хроникл[а-яё]*|circle', 'circle'],
    ['спотлайт|spotlight', 'spotlight circle'],
    ['пьюрити|пюрити|purity', 'purity circle'],
    ['вейк\\s*ап|вейкап|wake\\s*up', 'wake-up circle'],
    ['квик\\s*фикс|quick\\s*fix', 'quick fix circle'],
    ['ренессанс|renaissance', 'renaissance circle'],
    ['рестлесс|restless', 'restless circle'],
    ['лет\\s*ит\\s*гоу|let\\s*it\\s*go', 'to let it go circle'],
    ['(?:спф|spf)\\s*50', 'spf50 protective'],
    ['(?:спф|spf)\\s*30', 'spf30 protective'],
    ['су|su|солнцезащит[а-яё]*|от\\s*солнца|для\\s*солнца|после\\s*солнца|aftersun|афтерсан', 'su'],
    ['ликвид\\s*спелл|ликвид\\s*спел|спелл|liquid\\s*spell', 'liquid spell'],
    ['аутентик|органик[а-яё]*|authentic', 'authentic'],
    ['паста\\s*(?:энд|и|&)?\\s*лав|мужск[а-яё]*|для\\s*мужчин|для\\s*бритья|после\\s*бритья|бород[а-яё]*|pasta', 'pasta love'],

    // Activators & Powders & Perm
    ['окислител[а-яё]*|оксид[а-яё]*|активатор[а-яё]*|проявител[а-яё]*|гидроген[а-яё]*|hidrogen[a-z]*|aktivator[a-z]*|activator[a-z]*', 'activator'],
    ['порошок|пудр[аиуе]?\\s*осветля[а-яё]*|осветляющ[а-яё]*\\s*пудр[аиуе]?|пудр[аиуе]?|блондор|бланш|blans|blanš|bleach[a-z]*|powder', 'powder bleaching'],
    ['либерти|liberty', 'liberty powder'],
    ['толеранс|tolerance', 'tolerance gel'],
    ['прогресс|progress', 'progress powder'],
    ['файнест|финест|пигмент[а-яё]*|finest|fin\\s*pig', 'fin pig'],
    ['баланс|balance', 'balance'],
    ['букле|boucle', 'boucle'],
    ['нейтрализатор|neutralizer|фиксаж', 'neutralizer'],

    // Product types
    ['шампун[а-яё]*|шамп[а-яё]*|sampon[a-z]*|šampon[a-z]*|shamp[a-z]*', 'shampoo'],
    ['кондиционер[а-яё]*|кондиц[а-яё]*|кондей[а-яё]*|кондишн[а-яё]*|бальзам[а-яё]*|regenerator[a-z]*|balzam[a-z]*|condic[a-z]*', 'conditioner'],
    ['маск[аиуой]|maska', 'mask'],
    ['молочк[а-яё]*|mleko|milk', 'milk'],
    ['сыворотк[а-яё]*|серум[а-яё]*|serum', 'serum'],
    ['масл[аоу][а-яё]*|ulje|oil', 'oil'],
    ['спре[йяю]|sprej|spray', 'spray'],
    ['крем[а-яё]*|crema|cream', 'cream'],
    ['флюид[а-яё]*|fluid', 'fluid'],
    ['скраб[а-яё]*|пилинг[а-яё]*|scrub|srub|piling', 'srub scrub'],
    ['тв[её]рд[а-яё]*|кусков[а-яё]*|мыло|čvrsti|bar|solid', 'bar solid'],
    ['рефил[а-яё]*|долив[а-яё]*|запасн[а-яё]*|refill|refil', 'refill'],
    ['тревел[а-яё]*|трэвел[а-яё]*|дорожн[а-яё]*|мини\\b|пробник[а-яё]*|travel', 'travel'],
    ['термозащит[а-яё]*|увлажняющ[а-яё]*|питательн[а-яё]*', ' ']
  ];

  const WORD_NUMBERS = {
    'один': 1, 'одна': 1, 'одну': 1, 'одних': 1, 'раз': 1, 'jedan': 1, 'jedna': 1, 'jedno': 1,
    'два': 2, 'две': 2, 'двух': 2, 'пару': 2, 'пара': 2, 'dva': 2, 'dve': 2,
    'три': 3, 'трех': 3, 'трёх': 3, 'tri': 3,
    'четыре': 4, 'четырёх': 4, 'cetiri': 4, 'četiri': 4,
    'пять': 5, 'пятеро': 5, 'pet': 5,
    'шесть': 6, 'sest': 6, 'šest': 6,
    'семь': 7, 'sedam': 7,
    'восемь': 8, 'osam': 8,
    'девять': 9, 'devet': 9,
    'десять': 10, 'deset': 10
  };

  // Volume rules (pattern strings without outer boundaries)
  const VOLUME_KEYWORDS = [
    { pattern: '2000\\s*(?:ml|мл)?|2\\s*(?:l|л|литра|литров|литр|litra)|двухлитров[а-яё]*', norm: '2000ml', isRefillHint: true },
    { pattern: '1000\\s*(?:ml|мл)?|1\\s*(?:l|л|литра|литров|литр|litar|litra)|литр(?:а|овый|овая|овых|овую|ов)?|litar|litarski', norm: '1000ml' },
    { pattern: '900\\s*(?:ml|мл)?', norm: '900ml' },
    { pattern: '800\\s*(?:g|gr|г|гр)?', norm: '800g' },
    { pattern: '750\\s*(?:ml|мл)?', norm: '750ml' },
    { pattern: '500\\s*(?:ml|мл|g|gr|г|гр)?|пол\\s*-?\\s*литра|0[.,]5\\s*(?:l|л)?', norm: '500ml' },
    { pattern: '450\\s*(?:g|gr|г|гр)?', norm: '450g' },
    { pattern: '400\\s*(?:ml|мл)?', norm: '400ml' },
    { pattern: '300\\s*(?:ml|мл)?', norm: '300ml' },
    { pattern: '280\\s*(?:ml|мл)?', norm: '280ml' },
    { pattern: '250\\s*(?:ml|мл)?', norm: '250ml' },
    { pattern: '200\\s*(?:ml|мл)?', norm: '200ml' },
    { pattern: '150\\s*(?:ml|мл)?', norm: '150ml' },
    { pattern: '135\\s*(?:ml|мл)?', norm: '135ml' },
    { pattern: '125\\s*(?:ml|мл)?', norm: '125ml' },
    { pattern: '100\\s*(?:ml|мл|g|gr|г|гр)?', norm: '100ml' },
    { pattern: '90\\s*(?:ml|мл)?', norm: '90ml' },
    { pattern: '75\\s*(?:ml|мл)?', norm: '75ml' },
    { pattern: '60\\s*(?:ml|мл)?', norm: '60ml' },
    { pattern: '50\\s*(?:ml|мл)?', norm: '50ml' }
  ];

  const ACTIVATOR_PCT_TO_VOL = [
    { re: new RegExp(`(^|[^${BOUNDARY_CLASS}])1[.,]5\\s*%(?=$|\\s|[^${BOUNDARY_CLASS}])`, 'gi'), volTag: '5vol' },
    { re: wbRe('5\\s*(?:vol|вол[а-яё]*)', 'gi'), volTag: '5vol' },
    { re: new RegExp(`(^|[^${BOUNDARY_CLASS}])2[.,]1\\s*%(?=$|\\s|[^${BOUNDARY_CLASS}])`, 'gi'), volTag: '7vol' },
    { re: wbRe('7\\s*(?:vol|вол[а-яё]*)', 'gi'), volTag: '7vol' },
    { re: new RegExp(`(^|[^${BOUNDARY_CLASS}])3\\s*%(?=$|\\s|[^${BOUNDARY_CLASS}])`, 'gi'), volTag: '10vol' },
    { re: wbRe('10\\s*(?:vol|вол[а-яё]*)', 'gi'), volTag: '10vol' },
    { re: new RegExp(`(^|[^${BOUNDARY_CLASS}])4[.,]5\\s*%(?=$|\\s|[^${BOUNDARY_CLASS}])`, 'gi'), volTag: '15vol' },
    { re: wbRe('15\\s*(?:vol|вол[а-яё]*)', 'gi'), volTag: '15vol' },
    { re: new RegExp(`(^|[^${BOUNDARY_CLASS}])6\\s*%(?=$|\\s|[^${BOUNDARY_CLASS}])`, 'gi'), volTag: '20vol' },
    { re: wbRe('20\\s*(?:vol|вол[а-яё]*)', 'gi'), volTag: '20vol' },
    { re: new RegExp(`(^|[^${BOUNDARY_CLASS}])9\\s*%(?=$|\\s|[^${BOUNDARY_CLASS}])`, 'gi'), volTag: '30vol' },
    { re: wbRe('30\\s*(?:vol|вол[а-яё]*)', 'gi'), volTag: '30vol' },
    { re: new RegExp(`(^|[^${BOUNDARY_CLASS}])12\\s*%(?=$|\\s|[^${BOUNDARY_CLASS}])`, 'gi'), volTag: '40vol' },
    { re: wbRe('40\\s*(?:vol|вол[а-яё]*)', 'gi'), volTag: '40vol' }
  ];

  function normVolumeStr(vol) {
    return String(vol || '').toLowerCase().replace(/\s+/g, '').replace(/gr$/, 'g');
  }

  function buildNormalizedText(raw) {
    let s = ' ' + String(raw || '').toLowerCase() + ' ';
    s = s.replace(/(\d{1,2})\s*(?:точка|точку|zarez|tačka|tacka|,)\s*(\d{1,2})/g, '$1.$2');
    for (const [w, num] of Object.entries(WORD_NUMBERS)) {
      s = s.replace(wbRe(w, 'gi'), `$1 ${num} `);
    }
    for (const [pat, rep] of PHRASE_SYNONYMS) {
      s = replaceWord(s, pat, rep);
    }
    return s;
  }

  function extractVolumesAndActivator(text) {
    let cleaned = text;
    const foundVolumes = [];
    let isRefillHint = false;
    let activatorVol = null;

    for (const act of ACTIVATOR_PCT_TO_VOL) {
      if (new RegExp(act.re.source, 'i').test(cleaned)) {
        activatorVol = act.volTag;
        cleaned = cleaned.replace(new RegExp(act.re.source, 'gi'), '$1 ');
      }
    }

    for (const vk of VOLUME_KEYWORDS) {
      const testRe = wbRe(vk.pattern, 'i');
      if (testRe.test(cleaned)) {
        foundVolumes.push(vk.norm);
        if (vk.isRefillHint) isRefillHint = true;
        cleaned = cleaned.replace(wbRe(vk.pattern, 'gi'), '$1 ');
      }
    }

    if (wbRe('больш[а-яё]*|салонн[а-яё]*|velik[a-z]*|prof[a-z]*', 'i').test(cleaned)) {
      foundVolumes.push('1000ml');
      cleaned = cleaned.replace(wbRe('больш[а-яё]*|салонн[а-яё]*|velik[a-z]*|prof[a-z]*', 'gi'), '$1 ');
    }

    return { cleaned, foundVolumes, isRefillHint, activatorVol };
  }

  function extractQuantity(text) {
    let cleaned = text;
    let qty = 1;

    const unitSuffix = '(?:шт(?:ук[аи]?)?|kom(?:ada)?|бутыл[а-яё]*|бан(?:ок|ки|оч[а-яё]*)?|тюб(?:ик[а-яё]*)?|флакон[а-яё]*|пакет[а-яё]*|саше|уп(?:ак[а-яё]*)?)';
    const reUnit = new RegExp(`(^|[^${BOUNDARY_CLASS}])(?:по\\s+)?(\\d{1,2})\\s*${unitSuffix}\\.?`, 'i');
    const mUnit = cleaned.match(reUnit);
    if (mUnit) {
      const val = parseInt(mUnit[2], 10);
      if (val >= 1 && val <= 99) {
        qty = val;
        cleaned = cleaned.replace(reUnit, '$1 ');
        return { cleaned, qty };
      }
    }

    const reXBefore = /(^|\s)[xх×]\s*(\d{1,2})(?=$|\s)/i;
    const mX1 = cleaned.match(reXBefore);
    if (mX1) {
      const val = parseInt(mX1[2], 10);
      if (val >= 1 && val <= 99) {
        qty = val;
        cleaned = cleaned.replace(reXBefore, '$1 ');
        return { cleaned, qty };
      }
    }

    const reXAfter = /(^|\s)(\d{1,2})\s*[xх×](?=$|\s)/i;
    const mX2 = cleaned.match(reXAfter);
    if (mX2) {
      const val = parseInt(mX2[2], 10);
      if (val >= 1 && val <= 99) {
        qty = val;
        cleaned = cleaned.replace(reXAfter, '$1 ');
        return { cleaned, qty };
      }
    }

    const spfMatch = cleaned.match(/\bspf\s*(30|50)\b/i);
    const spfVal = spfMatch ? spfMatch[1] : null;

    const bareNums = [];
    const bareRe = /(?:^|\s)(\d{1,2})(?=\s|$)/g;
    let m;
    while ((m = bareRe.exec(cleaned)) !== null) {
      const before = cleaned.slice(Math.max(0, m.index - 8), m.index);
      if (/(?:no\.?|#|№|spf|от\s*)\s*$/i.test(before)) continue;
      const n = parseInt(m[1], 10);
      if (spfVal && String(n) === spfVal) continue;
      if (n >= 1 && n <= 30) {
        bareNums.push({ n, index: m.index, len: m[0].length });
      }
    }

    if (bareNums.length > 0) {
      const chosen = bareNums[bareNums.length - 1];
      qty = chosen.n;
      cleaned = cleaned.slice(0, chosen.index) + ' ' + cleaned.slice(chosen.index + chosen.len);
    }

    return { cleaned, qty };
  }

  function splitInputSegments(rawText) {
    const rough = String(rawText || '')
      .split(/[\n,;]+/)
      .map(s => s.replace(/^\s*(?:\d+[.)]\s+|[-•*]\s+)/, '').trim())
      .filter(Boolean);

    const finalSegs = [];
    const splitConnectors = wbRe('плюс|а\\s+также|ещё|еще', 'gi');
    for (const seg of rough) {
      const subParts = seg.split(splitConnectors).filter(p => p && p.trim().length > 1);
      for (const sp of subParts) {
        const andParts = sp.split(/\s+и\s+/i);
        if (andParts.length > 1) {
          let current = andParts[0];
          for (let i = 1; i < andParts.length; i++) {
            const next = andParts[i].trim();
            const nextLooksLikeProductOrShade =
              /(?:шампун|кондиц|маск|масл|спре|крем|флюид|пудр|окисл|оксид|актив|мусс|лак|воск|глина|ойл|паста|серкл|мину|нуну|мелу|момо|деде|волу|солу|алхим|харт|вью|презент|shamp|cond|mask|oil|spray|cream|powder|activ|\d{1,2}[.,]\d{1,2})/i.test(next);
            if (nextLooksLikeProductOrShade) {
              if (current.trim()) finalSegs.push(current.trim());
              current = next;
            } else {
              current += ' и ' + next;
            }
          }
          if (current.trim()) finalSegs.push(current.trim());
        } else if (sp.trim()) {
          finalSegs.push(sp.trim());
        }
      }
    }
    return finalSegs;
  }

  function buildCatalogIndex(catalog) {
    return (catalog || []).map(item => {
      const cleanName = (item.name_clean || item.name || '').toLowerCase();
      const cat = (item.category || '').toLowerCase();
      const sub = (item.sub_category || '').toLowerCase();
      const descRu = (item.desc_ru || '').toLowerCase();
      const descSr = (item.desc_sr || '').toLowerCase();
      const volNorm = normVolumeStr(item.volume);

      const searchBlob = `${cleanName} ${sub} ${cat}`;
      const tokens = new Set(
        translit(`${searchBlob} ${descRu} ${descSr}`)
          .replace(/[^a-z0-9.]+/g, ' ')
          .trim()
          .split(/\s+/)
          .filter(t => t.length >= 2)
      );
      const titleTokens = new Set(
        translit(cleanName)
          .replace(/[^a-z0-9.]+/g, ' ')
          .trim()
          .split(/\s+/)
          .filter(Boolean)
      );

      return {
        item,
        cleanName,
        cat,
        sub,
        volNorm,
        tokens,
        titleTokens,
        isTravel: cat.includes('travel'),
        isRefill: cleanName.includes('refill') || cleanName.includes('refil')
      };
    });
  }

  function matchDyeLine(normText, lastDyeKey) {
    if (/\bmaskdye\b/.test(normText)) return 'MASK_VIBRACHROM';
    if (/\bviewdye\b/.test(normText)) return 'VIEW_COLOR';
    if (/\btptdye\b/.test(normText)) return 'THE_PRESENT_TIME';

    // "mask" without care-line words + shade pattern (either dot "7.1" or space-separated "7 1" / "6 27")
    const hasCareFamily = /\b(?:nounou|momo|melu|minu|dede|volu|solu|love|oi|circle|heart|su|nourishing|travel|powder|bleaching)\b/.test(normText);
    if (!hasCareFamily && /\bmask\b/.test(normText)) {
      if (/\b(?:0\.\d{2}|1[02]\.\d{1,2}|[1-9]\.\d{1,2})\b/.test(normText) ||
          /\b(?:0|1[02]|[1-9])\s+\d{1,2}\b/.test(normText) ||
          /\bmask\s+(?:[1-9]|10|12)\b/.test(normText)) {
        return 'MASK_VIBRACHROM';
      }
    }

    // Inherit previous dye line if segment is purely shade token(s)
    const stripped = normText
      .replace(/\b(?:0\.\d{2}|1[02]\.\d{1,2}|[1-9]\.\d{1,2}|clear|00|\d{1,2})\b/gi, '')
      .replace(wbRe('шт[а-яё]*|kom[a-z]*|тюб[а-яё]*|тон|оттен[а-яё]*', 'gi'), '')
      .trim();
    if (lastDyeKey && stripped.length <= 2 && (/\b(?:0\.\d{2}|1[02]\.\d{1,2}|[1-9]\.\d{1,2}|clear|00)\b/i.test(normText) || /\b(?:0|1[02]|[1-9])\s+\d{1,2}\b/.test(normText))) {
      return lastDyeKey;
    }

    return null;
  }

  function findMatchingShade(shadeCandidate, validShades) {
    if (!validShades || !validShades.length) return null;
    const cand = String(shadeCandidate).trim().toUpperCase();

    for (const s of validShades) {
      if (s.toUpperCase() === cand) return s;
    }
    for (const s of validShades) {
      const parts = s.toUpperCase().split(/\s+/);
      if (parts.length > 1 && parts[parts.length - 1] === cand) return s;
    }
    if (/^\d{1,2}$/.test(cand)) {
      const withZero = `${cand}.0`;
      for (const s of validShades) {
        if (s.toUpperCase() === withZero) return s;
      }
    }
    return null;
  }

  function extractShadesAndQuantities(rawSeg, validShades, defaultQty) {
    const results = [];
    let work = String(rawSeg || '').toLowerCase();
    work = work.replace(/(\d{1,2})\s*(?:точка|точку|zarez|tačka|tacka|,)\s*(\d{1,2})/g, '$1.$2');
    for (const [w, num] of Object.entries(WORD_NUMBERS)) {
      work = work.replace(wbRe(w, 'gi'), `$1 ${num} `);
    }

    // Convert spoken space-separated shades ("6 21" -> "6.21", "7 1" -> "7.1") if valid in palette
    const validSet = new Set((validShades || []).map(s => s.toUpperCase()));
    work = work.replace(
      new RegExp(`(^|[^${BOUNDARY_CLASS}])(0|1[02]|[1-9])\\s+(\\d{1,2})(?!\\s*(?:шт|kom|тюб))(?=$|[^${BOUNDARY_CLASS}])`, 'gi'),
      (full, pre, a, b) => {
        const candidate = `${a}.${b}`;
        if (validSet.has(candidate.toUpperCase())) {
          return `${pre}${candidate}`;
        }
        return full;
      }
    );

    const shadeTokenRe = new RegExp(`(?:^|[^${BOUNDARY_CLASS}])(0\\.\\d{2}|1[02]\\.\\d{1,2}|[1-9]\\.\\d{1,2}|clear|клир|00)(?=$|[^${BOUNDARY_CLASS}])`, 'gi');
    const matches = [];
    let m;
    while ((m = shadeTokenRe.exec(work)) !== null) {
      let tok = m[1].toUpperCase();
      if (tok === 'КЛИР') tok = 'CLEAR 00';
      matches.push({ tok, start: m.index, end: m.index + m[0].length });
    }

    if (matches.length === 0) {
      const cleanedBase = work.replace(wbRe('mask|маск[аиу]?|view|вью[а-яё]*|tpt|презент[а-яё\\s]*|краск[а-яё]*|тон|оттен[а-яё]*', 'gi'), '$1 ');
      const baseRe = /\b([1-9]|10|12)\b/g;
      const bm = baseRe.exec(cleanedBase);
      if (bm) {
        matches.push({ tok: bm[1], start: bm.index, end: bm.index + bm[0].length });
      }
    }

    for (let i = 0; i < matches.length; i++) {
      const matchedShade = findMatchingShade(matches[i].tok, validShades);
      if (!matchedShade) continue;

      const sliceEnd = i + 1 < matches.length ? matches[i + 1].start : work.length;
      const afterSlice = work.slice(matches[i].end, sliceEnd);
      let q = defaultQty;
      const qMatch =
        afterSlice.match(/^\s*[-—:]*\s*(\d{1,2})\s*(?:шт|kom|тюб|$)/i) ||
        afterSlice.match(/^\s*[xх×]\s*(\d{1,2})\b/i);
      if (qMatch) {
        const parsed = parseInt(qMatch[1], 10);
        if (parsed >= 1 && parsed <= 99) q = parsed;
      }

      results.push({ shade: matchedShade, qty: q });
    }

    return results;
  }

  const DISTINCTIVE_TOKENS = new Set([
    'nounou', 'momo', 'melu', 'minu', 'dede', 'volu', 'solu', 'oi', 'alchemic', 'energizing',
    'renewing', 'nourishing', 'purifyng', 'rebalancing', 'wellbeing', 'detoxifying', 'calming',
    'replumping', 'elevating', 'su', 'pasta', 'authentic', 'circle', 'liquid', 'spell',
    'butter', 'luster', 'souffle', 'keratin', 'sealer', 'primer', 'dust', 'liberty',
    'tolerance', 'progress', 'boucle', 'balance', 'fin', 'pig', 'silver', 'chocolate',
    'copper', 'golden', 'tabacco', 'coral', 'teal', 'heart', 'glass', 'sheer', 'glaze',
    'wax', 'salt', 'sea', 'dry', 'mousse', 'hairspray', 'clay', 'pomade', 'paste'
  ]);

  function scoreCatalogEntry(entry, queryTokens, foundVolumes, isRefillHint, activatorVol, rawCode) {
    if (rawCode && entry.item.code.toLowerCase() === rawCode.toLowerCase()) {
      return 1000;
    }

    let score = 0;
    const cleanTitle = translit(entry.cleanName);

    if (activatorVol) {
      if (entry.cat === 'activator' && entry.cleanName.includes(activatorVol)) {
        return 500;
      }
      if (entry.cat !== 'activator') score -= 60;
    }

    let titleHits = 0;
    let metaHits = 0;
    for (const qt of queryTokens) {
      if (qt.length < 2) continue;
      if (qt === 'moreinside') {
        if (entry.cat.includes('more inside')) score += 20;
        continue;
      }
      if (qt === 'spf50' || qt === 'spf30') {
        const spfNum = qt.slice(3);
        if (cleanTitle.includes('spf') && cleanTitle.includes(spfNum)) {
          titleHits++;
          score += 90;
        }
        continue;
      }
      if (entry.titleTokens.has(qt) || cleanTitle.includes(qt)) {
        titleHits++;
        score += 25;
        if (DISTINCTIVE_TOKENS.has(qt)) score += 30;
      } else if (entry.tokens.has(qt)) {
        metaHits++;
        score += 8;
      } else {
        for (const tt of entry.titleTokens) {
          if (tt.length >= 4 && qt.length >= 4 && (tt.startsWith(qt) || qt.startsWith(tt))) {
            titleHits++;
            score += 14;
            break;
          }
        }
      }
    }

    if (titleHits === 0 && metaHits === 0) return -1;

    if (foundVolumes.length > 0) {
      const matchedVol = foundVolumes.some(
        v => entry.volNorm === normVolumeStr(v) || entry.volNorm.startsWith(normVolumeStr(v))
      );
      if (matchedVol) {
        score += 45;
      } else {
        score -= 22;
      }
    } else {
      if (entry.isTravel && !queryTokens.includes('travel')) score -= 18;
      if (entry.isRefill && !isRefillHint && !queryTokens.includes('refill')) score -= 14;
      if (entry.volNorm === '250ml' || entry.volNorm === '280ml') score += 6;
      else if (entry.volNorm === '1000ml') score += 2;
    }

    if (queryTokens.includes('travel') && entry.isTravel) score += 45;
    if ((queryTokens.includes('refill') || isRefillHint) && entry.isRefill) score += 40;

    if (queryTokens.includes('shampoo') && entry.cleanName.includes('shampoo')) score += 22;
    if (queryTokens.includes('conditioner') && (entry.cleanName.includes('conditioner') || entry.cleanName.includes('condicioner'))) score += 22;
    if (queryTokens.includes('mask') && (entry.cleanName.includes('mask') || entry.cleanName.includes('pak'))) score += 18;
    if (queryTokens.includes('bar') && (entry.cleanName.includes('bar') || entry.cleanName.includes('solid'))) score += 30;
    if (!queryTokens.includes('bar') && (entry.cleanName.includes('bar') || entry.cleanName.includes('solid'))) score -= 14;

    score -= entry.titleTokens.size * 0.5;
    return score;
  }

  function parseSmartOrderList(rawText, catalog, shadesDb) {
    const index = buildCatalogIndex(catalog);
    const segments = splitInputSegments(rawText);
    const matched = [];
    const unmatched = [];
    let lastDyeKey = null;

    for (const rawSeg of segments) {
      const codeMatch = rawSeg.match(/\b(d?7\d{4}|6\d{4}|8\d{4}|9\d{4}|dav-boje-0[1-5])\b/i);
      const rawCode = codeMatch ? codeMatch[1] : null;
      const normText = buildNormalizedText(rawSeg);

      // 1. Dye shade palette check
      const dyeKey = matchDyeLine(normText, lastDyeKey);
      if (dyeKey && shadesDb && shadesDb[dyeKey]) {
        lastDyeKey = dyeKey;
        const lineInfo = shadesDb[dyeKey];
        const validSet = new Set((lineInfo.shades || []).map(s => s.toUpperCase()));
        const normNoSpokenShades = normText.replace(
          new RegExp(`(^|[^${BOUNDARY_CLASS}])(0|1[02]|[1-9])\\s+(\\d{1,2})(?!\\s*(?:шт|kom|тюб))(?=$|[^${BOUNDARY_CLASS}])`, 'gi'),
          (full, pre, a, b) => (validSet.has(`${a}.${b}`.toUpperCase()) ? `${pre} ` : full)
        );
        const { qty: defaultQty } = extractQuantity(
          normNoSpokenShades.replace(/\b(?:0\.\d{2}|1[02]\.\d{1,2}|[1-9]\.\d{1,2}|00)\b/g, ' ')
        );
        const shadeMatches = extractShadesAndQuantities(rawSeg, lineInfo.shades, defaultQty);
        if (shadeMatches.length > 0) {
          for (const sm of shadeMatches) {
            matched.push({
              type: 'shade',
              lineKey: dyeKey,
              lineName: lineInfo.name,
              shade: sm.shade,
              volume: lineInfo.volume,
              mp_price: lineInfo.price_mp,
              qty: sm.qty,
              rawText: rawSeg
            });
          }
          continue;
        }
        // User explicitly asked for a dye line (e.g. "краска Mask 6.27" or "краска Mask")
        // Never silently substitute a hair care mask (like Vegetarian Mask) when a dye was requested!
        unmatched.push(rawSeg);
        continue;
      } else if (/view\s*gloss|глянец/i.test(rawSeg)) {
        lastDyeKey = null;
      }

      // 2. Regular product match
      const { cleaned: noVolText, foundVolumes, isRefillHint, activatorVol } = extractVolumesAndActivator(normText);
      const { cleaned: finalQueryText, qty } = extractQuantity(noVolText);

      const latinQuery = translit(finalQueryText).replace(/[^a-z0-9.]+/g, ' ').trim();
      const queryTokens = latinQuery
        .split(/\s+/)
        .filter(t => t.length >= 2 && !['dlya', 'dlja', 'za', 'na', 'ot', 'po', 'iz', 'sa', 'with', 'for', 'and', 'ili', 'nuzhen', 'nuzhna', 'nuzhno', 'davay', 'day'].includes(t));

      if (!rawCode && queryTokens.length === 0 && !activatorVol) {
        unmatched.push(rawSeg);
        continue;
      }

      const scored = [];
      for (const entry of index) {
        const sc = scoreCatalogEntry(entry, queryTokens, foundVolumes, isRefillHint, activatorVol, rawCode);
        if (sc >= 22) {
          scored.push({ entry, score: sc });
        }
      }

      scored.sort((a, b) => b.score - a.score);

      if (scored.length === 0) {
        unmatched.push(rawSeg);
        continue;
      }

      const best = scored[0].entry.item;
      const alts = [];
      const seenCodes = new Set();
      const minAltScore = Math.max(22, scored[0].score - 35);
      for (const s of scored) {
        if (s.score < minAltScore) break;
        if (!seenCodes.has(s.entry.item.code)) {
          seenCodes.add(s.entry.item.code);
          alts.push(s.entry.item);
        }
        if (alts.length >= 4) break;
      }

      matched.push({
        type: 'product',
        product: best,
        alternatives: alts,
        qty,
        volumeSpecified: foundVolumes.length > 0 || Boolean(activatorVol),
        rawText: rawSeg
      });
    }

    return { matched, unmatched };
  }

  global.DavinesSmartParser = { parseSmartOrderList };
})(_scope);

export const parseSmartOrderList = _scope.DavinesSmartParser.parseSmartOrderList;
