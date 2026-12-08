"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import CookieConsent from "./components/CookieConsent";

type Language = "ua" | "ru";
type Currency = "PLN" | "EUR";
type Product = {
  id: string;
  name: string;
  nameRu: string;
  brand: string;
  image: string;
  images: string[];
  category: string;
  problem: string[];
  price: number;
  sizes: { label: string; price: number }[];
  status: "available" | "low" | "waiting";
  description: { ua: string; ru: string };
  fullDescription: { ua: string; ru: string };
  chemistryGroups: string[];
};
type CartItem = { productId: string; size: string; qty: number };
type OrderItem = CartItem & { name: string; unitPrice: number };
type CheckoutDraft = {
  contactMethod?: ContactMethod;
  invoice?: boolean;
  invoiceDetails?: string;
  comment?: string;
  name?: string;
  phone?: string;
  phoneCode?: string;
  telegramUsername?: string;
  delivery?: string;
  country?: string;
  city?: string;
  destination?: string;
  items?: CartItem[];
};
type TelegramResume = {
  flowToken: string;
  resumeToken: string;
  status: "verified";
  username?: string | null;
  displayName?: string | null;
  phone?: string | null;
  draft?: CheckoutDraft | null;
};
type VideoItem = {
  id: string;
  type: "chemistry" | "equipment";
  title: { ua: string; ru: string };
};
type BundleItem = {
  productId: string;
  name: string;
  amount: string;
  qty?: number;
  pricePln?: number;
  priceEur?: number;
};
type Bundle = {
  id: string;
  title: { ua: string; ru: string };
  price: number;
  description: { ua: string; ru: string };
  items: BundleItem[];
  customPrice?: boolean;
};

type CuratedProduct = {
  name?: string;
  image: string;
  description: { ua: string; ru: string };
  chemistryGroups: string[];
};

type ContactMethod = "telegram" | "whatsapp" | "viber" | "phone";
const CONTACT_METHODS: ContactMethod[] = ["telegram", "whatsapp", "viber", "phone"];
const DELIVERY_COUNTRIES = [
  "Polska", "Deutschland", "United Kingdom", "Ireland", "Česko", "Slovensko",
  "Österreich", "Nederland", "België", "France", "Italia", "España",
  "Lietuva", "Latvija", "Eesti", "Danmark", "Sverige", "Norge", "Suomi",
  "Schweiz", "Portugal", "Україна",
];

const CART_KEY = "cleantapi-cart-v1";
const CHECKOUT_DRAFT_KEY = "cleantapi-checkout-draft-v1";
// Temporary simplified checkout for the current sales workflow. Set to false
// to restore the verified Telegram + delivery flow kept below.
const SIMPLE_CHECKOUT = true;
const CART_TTL = 30 * 24 * 60 * 60 * 1000;
const EUR_RATE_KEY = "cleantapi-eur-rate-v1";
const DEFAULT_EUR_RATE = 4.25;

function money(valuePln: number, _currency: Currency, eurRate: number) {
  const pln = new Intl.NumberFormat("pl-PL", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(valuePln);
  const eur = new Intl.NumberFormat("uk-UA", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(valuePln / eurRate);
  return `${pln} zł · ≈ ${eur} €`;
}

const videoItems: VideoItem[] = [
  {
    id: "Nd5sfUJHkjE",
    type: "chemistry",
    title: {
      ua: "Все про хімію для хімчистки меблів",
      ru: "Всё о химии для химчистки мебели",
    },
  },
  {
    id: "NCl8qnkkFnc",
    type: "chemistry",
    title: {
      ua: "Кислотні ополіскувачі для промивання",
      ru: "Кислотные ополаскиватели для промывки",
    },
  },
  {
    id: "vS5aXijIl14",
    type: "chemistry",
    title: {
      ua: "Засоби Global для основної хімчистки",
      ru: "Средства Global для основной химчистки",
    },
  },
  {
    id: "C-rs1IJS-QI",
    type: "chemistry",
    title: {
      ua: "Готовий набір для хімчистки авто",
      ru: "Готовый набор для химчистки авто",
    },
  },
  {
    id: "NWMhbbk4W38",
    type: "chemistry",
    title: {
      ua: "Коротка інструкція про хімію Chemspec",
      ru: "Краткая инструкция по химии Chemspec",
    },
  },
  {
    id: "Xwssbc6K6B8",
    type: "chemistry",
    title: {
      ua: "Порівняння готових наборів для хімчистки меблів",
      ru: "Сравнение готовых наборов для химчистки мебели",
    },
  },
  {
    id: "MK4PxYBj21Y",
    type: "chemistry",
    title: {
      ua: "Засоби Global для видалення плям сечі",
      ru: "Средства Global для удаления пятен мочи",
    },
  },
  {
    id: "1htMP2p91xY",
    type: "chemistry",
    title: { ua: "Пре-спреї World of Clean", ru: "Пре-спреи World of Clean" },
  },
  {
    id: "anEBba0priY",
    type: "equipment",
    title: {
      ua: "Як правильно користуватися миючим пилососом Santoemma SW15",
      ru: "Как правильно пользоваться моющим пылесосом Santoemma SW15",
    },
  },
  {
    id: "4jCd_RtuJjE",
    type: "equipment",
    title: {
      ua: "Як користуватися екстрактором Santoemma",
      ru: "Как пользоваться экстрактором Santoemma",
    },
  },
  {
    id: "-9JCjzxfqEA",
    type: "equipment",
    title: {
      ua: "Порівняння миючих пилососів Santoemma, Karcher і Profi",
      ru: "Сравнение моющих пылесосов Santoemma, Karcher и Profi",
    },
  },
];

const legacyBundles: Bundle[] = [
  {
    id: "bundle-start",
    title: { ua: "Готовий набір «Старт»", ru: "Готовый набор «Старт»" },
    price: 330,
    description: {
      ua: "Мінімальний стартовий набір хімії для хімчистки меблів, сидінь авто та килимів. Цих засобів вистачить на хімчистку 8–10 диванів. Вартість доставки уточнюється під час оформлення.",
      ru: "Минимальный стартовый набор химии для химчистки мебели, сидений авто и ковров. Средств хватит на химчистку 8–10 диванов. Стоимость доставки уточняется при оформлении.",
    },
    items: [
      { productId: "21", name: "Global Enzym", amount: "300 г" },
      { productId: "19", name: "Global Extraction", amount: "300 г" },
      { productId: "17", name: "Global Acid Ocean", amount: "1 л" },
      { productId: "16", name: "Global Urine", amount: "1 л" },
      { productId: "25", name: "Global OxyGo", amount: "500 мл" },
      { productId: "24", name: "Global Sta Kill", amount: "500 мл" },
      { productId: "26", name: "Global Stain Pro", amount: "250 мл" },
      { productId: "10", name: "World of Clean Spot Solve", amount: "250 мл" },
    ],
  },
  {
    id: "bundle-standard",
    title: { ua: "Готовий набір «Стандарт»", ru: "Готовый набор «Стандарт»" },
    price: 580,
    description: {
      ua: "Стандартний набір засобів для хімчистки меблів, сидінь авто та килимів. Цих засобів буде достатньо для хімчистки 35–45 диванів. Вартість доставки уточнюється під час оформлення.",
      ru: "Стандартный набор средств для химчистки мебели, сидений авто и ковров. Средств будет достаточно для химчистки 35–45 диванов. Стоимость доставки уточняется при оформлении.",
    },
    items: [
      { productId: "21", name: "Global Enzym", amount: "300 г" },
      { productId: "21", name: "Global Enzym", amount: "1 кг" },
      { productId: "19", name: "Global Extraction", amount: "1 кг" },
      { productId: "17", name: "Global Acid Ocean", amount: "5 л" },
      { productId: "16", name: "Global Urine", amount: "1 л" },
      { productId: "24", name: "Global Sta Kill", amount: "1 л" },
      { productId: "28", name: "World of Clean Eco POG", amount: "500 мл" },
      {
        productId: "27",
        name: "World of Clean Solution M Power",
        amount: "500 мл",
      },
      { productId: "25", name: "Global OxyGo", amount: "500 мл" },
      {
        productId: "30",
        name: "World of Clean SPM Atlantic Breeze",
        amount: "500 г",
      },
      { productId: "4", name: "Лакмусові папірці", amount: "1 шт" },
    ],
  },
  {
    id: "bundle-expert",
    title: { ua: "Готовий набір «Експерт»", ru: "Готовый набор «Эксперт»" },
    price: 640,
    description: {
      ua: "Набір «Експерт» — майстер хімчистки. Цих засобів буде достатньо для хімчистки 35–45 диванів. Вартість доставки уточнюється під час оформлення.",
      ru: "Набор «Эксперт» — мастер химчистки. Средств будет достаточно для химчистки 35–45 диванов. Стоимость доставки уточняется при оформлении.",
    },
    items: [
      { productId: "29", name: "World of Clean Shockwave", amount: "1 кг" },
      {
        productId: "30",
        name: "World of Clean SPM Atlantic Breeze",
        amount: "500 г",
      },
      { productId: "31", name: "World of Clean Blaze", amount: "500 г" },
      { productId: "28", name: "World of Clean Eco POG", amount: "500 мл" },
      {
        productId: "27",
        name: "World of Clean Solution M Power",
        amount: "500 мл",
      },
      { productId: "26", name: "Prochem Stain Pro", amount: "1 л" },
      { productId: "24", name: "Global Sta Kill", amount: "1 л" },
      { productId: "17", name: "Global Acid Ocean", amount: "5 л" },
      { productId: "14", name: "Pro Oxy Blast", amount: "500 мл" },
      { productId: "15", name: "Clinex Anti Spot", amount: "250 мл" },
      { productId: "19", name: "Global Extraction", amount: "1 кг" },
      { productId: "23", name: "Global Single Pass", amount: "500 г" },
      { productId: "16", name: "Global Urine", amount: "1 л" },
      { productId: "4", name: "Лакмусові папірці", amount: "1 шт" },
    ],
  },
  {
    id: "bundle-auto",
    title: {
      ua: "Готовий набір «Для хімчистки авто»",
      ru: "Готовый набор «Для химчистки авто»",
    },
    price: 505,
    description: {
      ua: "Комплект засобів для професійної хімчистки авто. Все необхідне в одному наборі. Вартість доставки уточнюється під час оформлення.",
      ru: "Комплект средств для профессиональной химчистки авто. Всё необходимое в одном наборе. Стоимость доставки уточняется при оформлении.",
    },
    items: [
      { productId: "21", name: "Global Enzym", amount: "1 кг" },
      { productId: "19", name: "Global Extraction", amount: "1 кг" },
      { productId: "13", name: "Koch Chemie Pol Star", amount: "1 л" },
      {
        productId: "11",
        name: "Koch Chemie Mehrzweckreiniger (MZR)",
        amount: "1 л",
      },
      { productId: "3", name: "Work Stuff Піноутворювач", amount: "1 шт" },
      { productId: "7", name: "Work Stuff Scrub", amount: "1 шт" },
      { productId: "34", name: "ADBL Tickler", amount: "1 шт" },
      { productId: "35", name: "Щітка", amount: "1 шт" },
      { productId: "12", name: "Koch Chemie Leather Star", amount: "1 л" },
      { productId: "40", name: "Fresso Interior Dressing", amount: "500 мл" },
      { productId: "50", name: "Fresso Glass Cleaner", amount: "500 мл" },
      { productId: "63", name: "Work Stuff Розпилювач", amount: "1 л" },
      { productId: "5", name: "Мікрофібра 40×40", amount: "1 шт" },
    ],
  },
];

const curatedProducts: Record<string, CuratedProduct> = {
  "8": {
    name: "Power Blast R130",
    image: "/products/global-power-blast-official.webp",
    chemistryGroups: ["prespray"],
    description: {
      ua: "Високолужний порошковий пре-спрей для сильних забруднень на синтетичних килимах і комерційних покриттях. Розчиняє в’їдений бруд і жирні плями. Розведення 1:66 у воді до 65°C. pH 12,5–12,8. Перед роботою перевірте стійкість кольору; не застосовуйте на делікатних натуральних тканинах.",
      ru: "Высокощелочной порошковый пре-спрей для сильных загрязнений на синтетических коврах и коммерческих покрытиях. Растворяет въевшуюся грязь и жирные пятна. Разведение 1:66 в воде до 65°C. pH 12,5–12,8. Перед работой проверьте стойкость цвета; не применяйте на деликатных натуральных тканях.",
    },
  },
  "16": {
    name: "Urine Stain Remover U301",
    image: "/products/global-urine-official.webp",
    chemistryGroups: ["stainRemovers", "odorNeutralizers"],
    description: {
      ua: "Готовий професійний засіб для плям сечі на оббивці та килимах. Допомагає нейтралізувати залишки солей сечі: нанесіть без розведення, витримайте приблизно 30 хвилин і промийте екстрактором з основним миючим засобом. Спочатку протестуйте на непомітній ділянці.",
      ru: "Готовое профессиональное средство для пятен мочи на обивке и коврах. Помогает нейтрализовать остатки солей мочи: нанесите без разведения, выдержите около 30 минут и промойте экстрактором с основным моющим средством. Сначала протестируйте на незаметном участке.",
    },
  },
  "17": {
    name: "Acid Ocean Rinse S550",
    image: "/products/global-acid-ocean-official.jpg",
    chemistryGroups: ["acidRinses"],
    description: {
      ua: "Кислотний ополіскувач для завершального екстракційного промивання після лужної хімії. Нейтралізує залишкову лужність і допомагає стабілізувати тканину. pH 3,5. Орієнтовне дозування: 40 мл на 10 л води; перед застосуванням звіртеся з етикеткою.",
      ru: "Кислотный ополаскиватель для завершающей экстракционной промывки после щелочной химии. Нейтрализует остаточную щёлочность и помогает стабилизировать ткань. pH 3,5. Ориентировочная дозировка: 40 мл на 10 л воды; перед применением сверьтесь с этикеткой.",
    },
  },
  "19": {
    name: "Extraction Clean S880",
    image: "/products/global-extraction-official.webp",
    chemistryGroups: ["detergents"],
    description: {
      ua: "Сильно концентрований порошковий засіб для екстракційного промивання дуже забруднених синтетичних килимів та оббивки. Формула містить антипінний компонент, не залишає липкого нальоту й добре працює за різної температури води. Дозування: близько 20 г на 10 л води.",
      ru: "Сильно концентрированное порошковое средство для экстракционной промывки очень загрязнённых синтетических ковров и обивки. Формула содержит антипенный компонент, не оставляет липкого налёта и хорошо работает при разной температуре воды. Дозировка: около 20 г на 10 л воды.",
    },
  },
  "20": {
    name: "Heavy Soil Booster S707",
    image: "/products/global-heavy-soil-official.jpg",
    chemistryGroups: ["prespray", "stainRemovers"],
    description: {
      ua: "Лужний підсилювач пре-спрею та знежирювач для важких жирних забруднень. Додавайте приблизно 30 мл на 1 л робочого розчину Power Blast або Enzym. Локально можна наносити на стійкі жирні плями, витримати 5–10 хвилин, пропрацювати щіткою та ретельно промити. pH 11–12.",
      ru: "Щелочной усилитель пре-спрея и обезжириватель для тяжёлых жирных загрязнений. Добавляйте примерно 30 мл на 1 л рабочего раствора Power Blast или Enzym. Локально можно наносить на стойкие жирные пятна, выдержать 5–10 минут, проработать щёткой и тщательно промыть. pH 11–12.",
    },
  },
  "21": {
    name: "Enzym Pro98",
    image: "/products/global-enzym-official.webp",
    chemistryGroups: ["prespray", "stainRemovers"],
    description: {
      ua: "Ензимний лужний пре-спрей для попередньої обробки білкових та органічних забруднень: крові, молока, сечі, їжі й напоїв. Розчиніть приблизно 15 г у 1 л води температурою до 55°C. pH близько 11,8. Не використовуйте на делікатних натуральних волокнах без попереднього тесту.",
      ru: "Энзимный щелочной пре-спрей для предварительной обработки белковых и органических загрязнений: крови, молока, мочи, еды и напитков. Растворите примерно 15 г в 1 л воды температурой до 55°C. pH около 11,8. Не используйте на деликатных натуральных волокнах без предварительного теста.",
    },
  },
  "22": {
    name: "Finish B110",
    image: "/products/global-finish-official.webp",
    chemistryGroups: ["acidRinses"],
    description: {
      ua: "Ультраконцентрований кислотний порошок для фінального екстракційного промивання та нейтралізації високого pH після пре-спрею. Можна додавати в бак екстрактора або наносити розпиленням. Розведення 1:660 — приблизно 15 г на 10 л води. pH 3,5.",
      ru: "Ультраконцентрированный кислотный порошок для финальной экстракционной промывки и нейтрализации высокого pH после пре-спрея. Можно добавлять в бак экстрактора или наносить распылением. Разведение 1:660 — примерно 15 г на 10 л воды. pH 3,5.",
    },
  },
  "23": {
    name: "Single Pass S103",
    image: "/products/global-single-pass-official.webp",
    chemistryGroups: ["detergents", "stainRemovers"],
    description: {
      ua: "Низькопінний порошковий засіб з активним киснем для екстракційного чищення білих, світлих і пастельних килимів, матраців та оббивки. Освіжає й освітлює поверхню. Розведення 1:500 — близько 20 г на 10 л води. pH 9,5; обов’язково перевірте стійкість кольору.",
      ru: "Низкопенное порошковое средство с активным кислородом для экстракционной чистки белых, светлых и пастельных ковров, матрасов и обивки. Освежает и осветляет поверхность. Разведение 1:500 — около 20 г на 10 л воды. pH 9,5; обязательно проверьте стойкость цвета.",
    },
  },
  "24": {
    name: "Sta Kill E205",
    image: "/products/global-sta-kill-official.webp",
    chemistryGroups: ["odorNeutralizers"],
    description: {
      ua: "Засіб 2-в-1 для очищення та нейтралізації запахів сечі, блювоти, вологи, плісняви й затхлості на килимах, матрацах та оббивці. Для прямого нанесення розведіть 1:4, залиште на 15–20 хвилин і промийте; для екстракції — приблизно 100 мл на 10 л води. pH 7.",
      ru: "Средство 2-в-1 для очистки и нейтрализации запахов мочи, рвоты, влаги, плесени и затхлости на коврах, матрасах и обивке. Для прямого нанесения разведите 1:4, оставьте на 15–20 минут и промойте; для экстракции — примерно 100 мл на 10 л воды. pH 7.",
    },
  },
  "25": {
    name: "OxyGo G102",
    image: "/products/global-oxygo-official.webp",
    chemistryGroups: ["stainRemovers"],
    description: {
      ua: "Готовий кислотний плямовивідник для складних плям кави, чаю, вина, коли, ягід, чорнила, барвників, сечі та блювоти. Нанесіть на пляму, працюйте від країв до центру, витримайте 2–3 хвилини, промокніть і промийте водою або екстрактором. pH 3,5; перед роботою зробіть тест.",
      ru: "Готовый кислотный пятновыводитель для сложных пятен кофе, чая, вина, колы, ягод, чернил, красителей, мочи и рвоты. Нанесите на пятно, работайте от краёв к центру, выдержите 2–3 минуты, промокните и промойте водой или экстрактором. pH 3,5; перед работой сделайте тест.",
    },
  },
  "41": {
    name: "P.O.G. P101",
    image: "/products/global-pog-cutout.png",
    chemistryGroups: ["stainRemovers"],
    description: {
      ua: "Розчинниковий плямовивідник для фарби, олії, жиру, фломастерів, чорнила, воску, смоли, лаку для нігтів, крему для взуття та графіті. Підходить для килимів, оббивки й текстилю після тесту. Наносьте засіб на серветку та тампонуйте пляму від країв до центру. Працюйте в рукавичках і добре провітрюйте приміщення.",
      ru: "Растворительный пятновыводитель для краски, масла, жира, фломастеров, чернил, воска, смолы, лака для ногтей, крема для обуви и граффити. Подходит для ковров, обивки и текстиля после теста. Наносите средство на салфетку и тампонируйте пятно от краёв к центру. Работайте в перчатках и хорошо проветривайте помещение.",
    },
  },
  "42": {
    name: "Wool Safe Prespray B134",
    image: "/products/global-wool-safe-official.webp",
    chemistryGroups: ["prespray"],
    description: {
      ua: "Спеціалізований пре-спрей для делікатних натуральних волокон: вовни, бавовни, бамбука, джуту та льону. Підходить для килимів і оббивки, чутливих до високого pH. Розведення 1:10, pH близько 7,8. Перед повним чищенням перевірте стійкість кольору й реакцію волокна.",
      ru: "Специализированный пре-спрей для деликатных натуральных волокон: шерсти, хлопка, бамбука, джута и льна. Подходит для ковров и обивки, чувствительных к высокому pH. Разведение 1:10, pH около 7,8. Перед полной чисткой проверьте стойкость цвета и реакцию волокна.",
    },
  },
  "51": {
    name: "Citra X Out A370",
    image: "/products/global-citra-x-out-official.webp",
    chemistryGroups: ["odorNeutralizers"],
    description: {
      ua: "Концентрований ароматизатор і нейтралізатор із цитрусово-лаймовим ароматом для запахів тварин, їжі, диму та вологи. Для розпилення розведіть 1:4; як добавку під час екстракційного промивання — близько 1:100. Не маскує роботу основної хімії та використовується після тесту на сумісність.",
      ru: "Концентрированный ароматизатор и нейтрализатор с цитрусово-лаймовым ароматом для запахов животных, еды, дыма и влаги. Для распыления разведите 1:4; как добавку при экстракционной промывке — около 1:100. Не заменяет основную химию и используется после теста на совместимость.",
    },
  },
  "46": {
    name: "Cotton Upholstery Cleaner",
    image: "/products/chemspec-cotton-upholstery-official.jpg",
    chemistryGroups: ["detergents", "acidRinses"],
    description: {
      ua: "М’який слабокислий порошковий засіб Chemspec для екстракційного чищення бавовняної оббивки та інших натуральних волокон рослинного походження. Допомагає зменшити ризик побуріння целюлозних волокон і скоротити час висихання; окремий пре-спрей не потрібен. Розчиніть 50 г у 2 л теплої води (1:19), перемішуйте 2–3 хвилини та використовуйте в миючому пилососі. pH 6,3. Професійний засіб: працюйте в рукавичках і захисних окулярах, не змішуйте з кислотами.",
      ru: "Мягкое слабокислое порошковое средство Chemspec для экстракционной чистки хлопковой обивки и других натуральных волокон растительного происхождения. Помогает снизить риск побурения целлюлозных волокон и сократить время высыхания; отдельный пре-спрей не требуется. Растворите 50 г в 2 л тёплой воды (1:19), перемешивайте 2–3 минуты и используйте в моющем пылесосе. pH 6,3. Профессиональное средство: работайте в перчатках и защитных очках, не смешивайте с кислотами.",
    },
  },
};

const PROBLEM_PRODUCT_IDS: Record<string, string[]> = {
  urine: ["16", "24", "51", "75"],
  blood: ["14", "18", "21", "26", "27", "29", "72", "76", "79", "91"],
  grease: ["8", "11", "20", "28", "31", "41", "72", "78", "79", "81", "91"],
  drinks: ["14", "25", "26", "27", "72", "79"],
};

const CHEMISTRY_GROUP_EXCLUSIONS: Record<string, string[]> = {
  acidRinses: ["74"],
  stainRemovers: ["21", "23", "29", "81"],
  odorNeutralizers: ["10"],
  carChemistry: [
    "10",
    "15",
    "17",
    "19",
    "22",
    "23",
    "26",
    "29",
    "30",
    "72",
    "75",
    "91",
  ],
};

const CHEMISTRY_GROUP_INCLUSIONS: Record<string, string[]> = {
  prespray: ["74"],
  odorNeutralizers: ["16"],
};

const ALL_PRODUCTS_FEATURED_IDS = ["21", "19", "17", "22", "25"];
const ALL_PRODUCTS_DEPRIORITIZED_IDS = ["13", "11", "12", "15", "18"];

const BRAND_PRODUCT_IDS: Record<string, string[]> = {
  brandChemspec: ["76", "78", "77", "79", "81", "46", "80"],
  brandWorldOfClean: ["29", "31", "30", "28", "74", "27", "10"],
  brandGlobal: [
    "21",
    "19",
    "22",
    "23",
    "16",
    "17",
    "41",
    "24",
    "51",
    "72",
    "25",
    "42",
    "20",
    "8",
    "75",
  ],
};

function problemsForProduct(id: string) {
  return [
    "general",
    ...Object.entries(PROBLEM_PRODUCT_IDS)
      .filter(([, ids]) => ids.includes(id))
      .map(([problem]) => problem),
  ];
}

function inferChemistryGroups(text: string) {
  const s = text.toLowerCase();
  const groups: string[] = [];
  if (/пре-спрей|преспрей|попередн|pre.?spray/.test(s)) groups.push("prespray");
  if (
    /основн(ий|ое|ого) миюч|екстракторн(ого|ое) чищ|миючий засіб|моющее средство/.test(
      s,
    )
  )
    groups.push("detergents");
  if (
    /кислотн.*ополіск|кислотн.*ополаск|зменшення ph|сниження ph|для промивки/.test(
      s,
    )
  )
    groups.push("acidRinses");
  if (
    /плямовивід|пятновывод|видалення .*плям|удаления .*пятен|відбілювач|отбеливатель|кров|ірж|ржав|кава|кофе|вино|ручк|маркер|фарб|краск/.test(
      s,
    )
  )
    groups.push("stainRemovers");
  if (
    /нейтраліз.*запах|нейтрализ.*запах|неприємн.*запах|плісняв|плесен|ароматизатор/.test(
      s,
    )
  )
    groups.push("odorNeutralizers");
  if (
    /авто|автомоб|інтер.?єр|интерьер|шкір|кож|пластик|скл|стекл|детейл/.test(s)
  )
    groups.push("carChemistry");
  return groups.length ? [...new Set(groups)] : ["detergents"];
}

function mapProduct(row: Record<string, unknown>): Product {
  let variants: Array<{ size?: string; price?: number }> = [];
  try {
    const parsed =
      typeof row.variants === "string"
        ? JSON.parse(row.variants)
        : row.variants;
    variants = Array.isArray(parsed)
      ? parsed.filter(
          (variant): variant is { size?: string; price?: number } =>
            Boolean(variant) && typeof variant === "object",
        )
      : [];
  } catch {
    variants = [];
  }
  const basePrice = Number(row.price) || 0;
  const sizes = variants.length
    ? variants.map((v) => ({
        label: v.size || "1 шт.",
        price: Number(v.price) || basePrice,
      }))
    : [{ label: "1 шт.", price: basePrice }];
  const id = String(row.id);
  const ua = String(row.description || row.short_desc || "");
  const ru = String(row.description_ru || ua);
  const fullUa = String(row.full_description || "").trim();
  const fullRu = String(row.full_description_ru || fullUa).trim();
  const name = String(row.name || "Товар");
  const nameRu = String(row.name_ru || name);
  const image = String(row.image_url || "");
  let gallery: string[] = [];
  try {
    const parsed =
      typeof row.images === "string" ? JSON.parse(row.images) : row.images;
    gallery = Array.isArray(parsed) ? parsed.map(String).filter(Boolean) : [];
  } catch {
    gallery = [];
  }
  const images = [...new Set([image, ...gallery].filter(Boolean))];
  const inferredChemistryGroups = Array.isArray(row.chemistry_groups)
    ? row.chemistry_groups.map(String)
    : inferChemistryGroups(`${name} ${row.short_desc} ${ua}`);
  const chemistryGroups = [
    ...new Set([
      ...inferredChemistryGroups.filter(
        (group) => !CHEMISTRY_GROUP_EXCLUSIONS[group]?.includes(id),
      ),
      ...Object.entries(CHEMISTRY_GROUP_INCLUSIONS)
        .filter(([, ids]) => ids.includes(id))
        .map(([group]) => group),
    ]),
  ];
  return {
    id,
    name,
    nameRu,
    brand: String(row.brand || "Професійна серія"),
    image: images[0] || "",
    images,
    category: String(row.category || "chemistry"),
    problem: problemsForProduct(id),
    price: Math.min(...sizes.map((v) => v.price)),
    sizes,
    status:
      row.in_stock === false || row.in_stock === "false"
        ? "waiting"
        : "available",
    description: { ua, ru },
    fullDescription: { ua: fullUa, ru: fullRu },
    chemistryGroups,
  };
}

function mapBundle(row: Record<string, unknown>): Bundle {
  let items: BundleItem[] = [];
  try {
    const parsed =
      typeof row.bundle_items === "string"
        ? JSON.parse(row.bundle_items)
        : row.bundle_items;
    items = Array.isArray(parsed)
      ? parsed
          .map((item: Record<string, unknown>) => ({
            productId: String(item.productId || item.product_id || ""),
            name: String(item.name || "Товар"),
            amount: String(item.amount || "1 шт"),
            qty: Number(item.qty) || 1,
            pricePln: Number(item.pricePln || item.price_pln) || undefined,
            priceEur: Number(item.priceEur || item.price_eur) || undefined,
          }))
          .filter((item) => item.productId)
      : [];
  } catch {
    items = [];
  }
  const ua = String(row.description || "");
  return {
    id: String(row.id),
    title: {
      ua: String(row.name || "Готовий набір"),
      ru: String(row.name_ru || row.name || "Готовый набор"),
    },
    price: Number(row.price) || 0,
    description: { ua, ru: String(row.description_ru || ua) },
    items,
    customPrice: (Number(row.price) || 0) <= 0,
  };
}

const productName = (product: Product, lang: Language) =>
  lang === "ru" ? product.nameRu : product.name;

// ---------- Search ----------
// Customers type in Ukrainian, Russian or Latin, often with typos or by the
// problem they have ("сеча", "кава") instead of the product name. The search
// below folds all scripts into one Latin form and expands common synonyms.
const CYR_TO_LAT: Record<string, string> = {
  а: "a", б: "b", в: "v", г: "g", ґ: "g", д: "d", е: "e", є: "e", ё: "e",
  ж: "zh", з: "z", и: "i", і: "i", ї: "i", й: "i", к: "k", л: "l", м: "m",
  н: "n", о: "o", п: "p", р: "r", с: "s", т: "t", у: "u", ф: "f", х: "h",
  ц: "c", ч: "ch", ш: "sh", щ: "sh", ъ: "", ы: "i", ь: "", э: "e", ю: "u",
  я: "a",
};

function foldText(value: string) {
  return value
    .toLowerCase()
    .replace(/[’'`ʼ]/g, "")
    .split("")
    .map((ch) => CYR_TO_LAT[ch] ?? ch)
    .join("")
    // Make Latin spellings line up with transliterated Cyrillic.
    .replace(/y/g, "i")
    .replace(/x/g, "ks")
    .replace(/w/g, "v")
    .replace(/q/g, "k")
    .replace(/ph/g, "f")
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/(.)\1+/g, "$1")
    .trim();
}

// Each group: any of these words finds products that mention any other.
const SEARCH_SYNONYMS: string[][] = [
  ["ензим", "энзим", "фермент", "enzym", "enzyme"],
  ["сеч", "моч", "urine", "уринн", "запах тварин", "кот", "кіт", "собак", "pet"],
  ["кров", "blood", "білков", "белков", "protein"],
  ["жир", "grease", "олія", "масл", "oil"],
  ["кав", "кофе", "coffee", "вин", "wine", "чай", "танін", "танин"],
  ["кислот", "acid", "ополіск", "ополаск", "rinse"],
  ["пре-спрей", "преспрей", "prespray", "pre spray", "попередн", "предварит"],
  ["пляма", "плям", "пятн", "stain", "плямовивід", "пятновывод"],
  ["шкір", "кож", "leather"],
  ["запах", "odor", "odour", "smell", "аромат", "парфум", "духи"],
  ["щітк", "щетк", "brush"],
  ["мікрофібр", "микрофибр", "рушник", "полотен", "towel"],
  ["екстракт", "экстракт", "extraction", "миючий пилосос", "моющий пылесос"],
  ["авто", "машин", "салон", "car"],
  ["килим", "ковер", "ковр", "carpet"],
  ["диван", "меблі", "мебел", "оббивк", "обивк", "sofa", "upholstery"],
  ["global", "глобал"],
  ["chemspec", "кемспек", "хемспек"],
  ["world of clean", "ворлд"],
];
const FOLDED_SYNONYMS = SEARCH_SYNONYMS.map((group) => group.map(foldText));

type SearchToken = { word: string; variants: string[] };

function searchTokens(query: string): SearchToken[] {
  return foldText(query)
    .split(" ")
    .filter((word) => word.length > 1)
    .map((raw) => {
      // Cut a grammatical ending so "сеча" also finds "сечі", "плями" finds "пляма".
      const word = raw.length > 4 ? raw.slice(0, -1) : raw;
      const variants = new Set([word]);
      if (word.length >= 3) {
        for (const group of FOLDED_SYNONYMS) {
          if (group.some((syn) => word.startsWith(syn) || syn.startsWith(word))) {
            group.forEach((syn) => variants.add(syn));
          }
        }
      }
      return { word, variants: [...variants] };
    });
}

type SearchIndexEntry = { title: string; main: string; full: string };

function productSearchIndex(product: Product): SearchIndexEntry {
  return {
    title: foldText(`${product.name} ${product.nameRu} ${product.brand}`),
    main: foldText(
      [
        product.name,
        product.nameRu,
        product.brand,
        product.description.ua,
        product.description.ru,
      ].join(" "),
    ),
    full: foldText(`${product.fullDescription.ua} ${product.fullDescription.ru}`),
  };
}

// Synonyms are checked against the name and short description; the long
// description only counts for the exact word, so results stay relevant.
function matchesSearch(entry: SearchIndexEntry, tokens: SearchToken[]) {
  return tokens.every(
    (token) =>
      token.variants.some((v) => entry.main.includes(v)) ||
      entry.full.includes(token.word),
  );
}

function titleScore(entry: SearchIndexEntry, tokens: SearchToken[]) {
  return tokens.filter((token) =>
    token.variants.some((v) => entry.title.includes(v)),
  ).length;
}

// ---------- Price per kg / litre ----------
function sizeAmount(label: string): { amount: number; unit: "kg" | "l" } | null {
  const match = label
    .toLowerCase()
    .replace(",", ".")
    .match(/(\d+(?:\.\d+)?)\s*(кг|kg|гр|г|g|мл|ml|л|l)(?![a-zа-яіїєґ])/);
  if (!match) return null;
  const value = Number(match[1]);
  if (!value) return null;
  switch (match[2]) {
    case "кг":
    case "kg":
      return { amount: value, unit: "kg" };
    case "г":
    case "гр":
    case "g":
      return { amount: value / 1000, unit: "kg" };
    case "мл":
    case "ml":
      return { amount: value / 1000, unit: "l" };
    default:
      return { amount: value, unit: "l" };
  }
}

function unitPriceInfo(product: Product, size: string) {
  const current = product.sizes.find((s) => s.label === size);
  const amount = current ? sizeAmount(current.label) : null;
  if (!current || !amount) return null;
  const perUnit = current.price / amount.amount;
  const comparable = product.sizes
    .map((s) => ({ s, a: sizeAmount(s.label) }))
    .filter((x) => x.a && x.a.unit === amount.unit)
    .map((x) => x.s.price / (x.a as { amount: number }).amount);
  const maxPerUnit = Math.max(...comparable);
  const saving =
    comparable.length > 1 && maxPerUnit > perUnit
      ? Math.round((1 - perUnit / maxPerUnit) * 100)
      : 0;
  return { perUnit, unit: amount.unit, saving };
}

const copy = {
  ua: {
    catalog: "Каталог",
    sets: "Готові набори",
    videos: "Відеопояснення",
    training: "Навчання",
    cart: "Кошик",
    eyebrow: "ПРОФЕСІЙНА ХІМІЯ ДЛЯ ХІМЧИСТКИ МЕБЛІВ",
    hero: "Засоби, які майстер перевірив у роботі",
    heroText:
      "Хімія, інвентар і обладнання, з якими Віталій працює щодня. Знаєте, що потрібно — знайдіть за назвою. Тільки починаєте — оберіть проблему, і ми підкажемо засіб.",
    choose: "Підібрати засіб",
    openCatalog: "Перейти до каталогу",
    checked: "Перевірено майстром",
    simple: "30 000+ підписників у TikTok",
    europe: "Доставка по ЄС, UK та Ірландії",
    problemTitle: "Що потрібно видалити?",
    problemText: "Оберіть проблему — покажемо відповідні товари",
    all: "Усі товари",
    urine: "Сеча та запах",
    blood: "Кров",
    grease: "Жирні плями",
    drinks: "Кава та вино",
    pets: "Сліди тварин",
    unsure: "Не знаю, що обрати",
    unsureContact: "Написати в Telegram",
    catalogTitle: "Каталог товарів",
    catalogText: "Спочатку оберіть розділ, а потім потрібну підкатегорію.",
    professionalCatalog: "ПРОФЕСІЙНИЙ КАТАЛОГ",
    chemistry: "Хімія",
    inventory: "Інвентар для хімчистки",
    equipment: "Обладнання",
    chemistryHint: "Професійні засоби для меблів, килимів та салону авто",
    inventoryHint: "Щітки, розпилювачі, мікрофібри та робочі аксесуари",
    equipmentHint: "Техніка для хімчистки меблів, авто та миття вікон",
    videosHint: "Практичні пояснення про хімію та обладнання",
    setsHint: "Зібрані комплекти для швидкого старту",
    trainingHint: "Навчальні матеріали та програми майстра",
    equipmentCatalog: "Обладнання для хімчистки меблів і авто",
    videoExplanations: "Відео пояснення",
    starterSets: "Готові стартові набори хімії",
    prespray: "Пре-спреї",
    detergents: "Основні миючі засоби",
    acidRinses: "Кислотні ополіскувачі",
    stainRemovers: "Плямовивідники",
    odorNeutralizers: "Нейтралізатори запахів",
    carChemistry: "Засоби для хімчистки авто",
    furnitureEquipment: "Для хімчистки меблів і авто",
    windowEquipment: "Для миття вікон",
    chemistryVideos: "Про хімію",
    equipmentVideos: "Про обладнання та миття вікон",
    sectionSoon:
      "Цей розділ уже підготовлений у структурі сайту. Товари й матеріали додамо наступним етапом.",
    backToAll: "Показати всі товари",
    available: "У наявності",
    low: "Закінчується",
    waiting: "Очікуємо постачання",
    from: "від",
    size: "Фасування",
    add: "Додати в кошик",
    added: "Додано",
    details: "Детальніше",
    loading: "Завантажуємо каталог…",
    fullDescription: "Про товар",
    perKg: "кг",
    perL: "л",
    bulkSaving: "вигідніше",
    boughtTogether: "З цим засобом зазвичай беруть",
    addShort: "+ Додати",
    addOneMore: "Додати ще",
    inCartShort: "У кошику:",
    checkoutShort: "Оформити",
    cartTitle: "Ваш кошик",
    cartEmpty: "Кошик поки порожній",
    cartHint: "Кошик зберігається на цьому пристрої 30 днів.",
    clear: "Очистити кошик",
    total: "Разом",
    continue: "Продовжити вибір",
    close: "Закрити",
    remove: "Видалити",
    checkout: "Оформити замовлення",
    checkoutTitle: "Дані для замовлення",
    name: "Ім’я та прізвище",
    phone: "Номер телефону",
    telegram: "Telegram",
    telegramUsername: "Ваш Telegram",
    telegramUsernamePlaceholder: "@username",
    telegramUsernameHint: "Де знайти: Telegram → Налаштування → Ім’я користувача.",
    telegramUsernameInvalid: "Вкажіть коректне ім’я користувача Telegram, наприклад @username.",
    contactMethod: "Де вам зручніше відповісти?",
    contactPhoneCall: "Дзвінок",
    contactHintOther: "Віталій напише вам на цей номер.",
    deliveryCountry: "Країна доставки",
    otherCountry: "Інша країна",
    deliveryNote: "Спосіб і вартість доставки Віталій узгодить з вами після заявки.",
    invoice: "Потрібна фактура (faktura VAT / invoice)",
    invoiceDetails: "Назва фірми та NIP / VAT",
    invoiceDetailsPlaceholder: "Напр.: CleanPro Sp. z o.o., NIP 1234567890",
    invoiceRequired: "Вкажіть назву фірми та NIP / VAT для фактури.",
    comment: "Коментар (необов’язково)",
    commentPlaceholder: "Напр.: потрібно до п’ятниці, або питання щодо товару",
    orderSuccessTextOther: "Ми отримали вашу заявку. Віталій зв’яжеться з вами найближчим часом за вказаним контактом.",
    telegramVerifyTitle: "Підтвердження Telegram",
    telegramVerifyText:
      "Telegram відкриється внизу екрана. Розгорніть його та виконайте 3 короткі кроки:",
    telegramVerifyStepStart: "Натисніть синю кнопку Start.",
    telegramVerifyStepPhone: "Натисніть «Поділитися номером Telegram».",
    telegramVerifyStepReturn: "У боті натисніть «Продовжити оформлення».",
    telegramVerifyButton: "Відкрити Telegram і натиснути START",
    telegramOpening: "Відкриваємо Telegram…",
    telegramWaiting: "Очікуємо підтвердження в Telegram…",
    telegramReopen: "Ще не підтвердили? Відкрити бота повторно",
    telegramVerified: "Telegram підтверджено",
    telegramRestart: "Підтвердити ще раз",
    telegramRequired: "Спочатку підтвердьте Telegram через бота.",
    delivery: "Спосіб доставки",
    post: "InPost — поштомат",
    courier: "Кур’єр InPost / DHL",
    pickup: "Самовивіз",
    agreeDelivery: "Узгодити з менеджером",
    country: "Країна",
    city: "Місто",
    destination: "Відділення пошти або адреса",
    sendOrder: "Надіслати замовлення",
    sending: "Надсилаємо…",
    orderSuccess: "Замовлення успішно надіслано",
    orderSuccessText:
      "Ми отримали ваше замовлення. Зараз відкриється чат із Віталієм у Telegram.",
    contactVitalii: "Відкрити чат із Віталієм",
    telegramMessage:
      "Добрий день! Я сформував кошик на сайті та хочу оформити замовлення.",
    closeSuccess: "Закрити",
    orderError: "Не вдалося надіслати замовлення. Спробуйте ще раз.",
    orderSetupError: "Замовлення не передалося менеджеру. Перевірте налаштування Telegram-групи в Netlify.",
    orderProductError: "Один із товарів або вибраних об’ємів уже недоступний. Поверніться до кошика й оновіть вибір.",
    required: "Заповніть обов’язкові поля.",
    backToCart: "Повернутися до кошика",
    trainingTitle: "Курс із професійної хімчистки",
    trainingText:
      "Практичне навчання Віталія: робота з хімією, обладнанням і складними забрудненнями.",
    openCourse: "Перейти на сторінку курсу",
    followMaster: "Віталій у соцмережах",
    contactsText: "Відео, практичні поради та робочі приклади з хімчистки.",
    videoLibrary: "База практичних відео",
    videoTitle: "Дивіться, як майстер працює з хімією та обладнанням",
    videoText:
      "Короткі пояснення без зайвої теорії: вибір засобу, правильне розведення, техніка роботи й типові помилки.",
    videoChemistryText:
      "Застосування засобів, готові набори, пропорції та робота зі складними плямами.",
    videoEquipmentText:
      "Налаштування техніки, догляд за обладнанням і практичні прийоми.",
    openYoutube: "Перейти на YouTube-канал",
    watchVideo: "Дивитися відео",
    closeVideo: "Закрити відео",
    quickSearchTitle: "Знайти товар",
    quickSearchHint: "Назва, бренд або пляма: ензим, сеча, кава…",
    searchButton: "Знайти",
    searchProducts: "Пошук: назва, бренд або тип плями",
    clearSearch: "Очистити пошук",
    shareProduct: "Поділитись",
    linkCopied: "Посилання скопійовано",
    askVitalii: "Запитати Віталія про цей товар",
    askVitaliiText: "Вітаю! Хочу запитати про товар",
    showAllResults: "Показати всі результати",
    nothingFound: "Нічого не знайшли?",
    askInTelegram: "Напишіть Віталію в Telegram →",
    shownProducts: "Показано",
    ofProducts: "із",
    productsWord: "товарів",
    openFullCatalog: "Переглянути весь каталог",
    showMoreProducts: "Показати ще товари",
    noProducts: "За цим запитом товарів не знайдено",
  },
  ru: {
    catalog: "Каталог",
    sets: "Готовые наборы",
    videos: "Видеообъяснения",
    training: "Обучение",
    cart: "Корзина",
    eyebrow: "ПРОФЕССИОНАЛЬНАЯ ХИМИЯ ДЛЯ ХИМЧИСТКИ МЕБЕЛИ",
    hero: "Средства, которые мастер проверил в работе",
    heroText:
      "Химия, инвентарь и оборудование, с которыми Виталий работает каждый день. Знаете, что нужно — найдите по названию. Только начинаете — выберите проблему, и мы подскажем средство.",
    choose: "Подобрать средство",
    openCatalog: "Перейти в каталог",
    checked: "Проверено мастером",
    simple: "30 000+ подписчиков в TikTok",
    europe: "Доставка по ЕС, UK и Ирландии",
    problemTitle: "Что нужно удалить?",
    problemText: "Выберите проблему — покажем подходящие товары",
    all: "Все товары",
    urine: "Моча и запах",
    blood: "Кровь",
    grease: "Жирные пятна",
    drinks: "Кофе и вино",
    pets: "Следы животных",
    unsure: "Не знаю, что выбрать",
    unsureContact: "Написать в Telegram",
    catalogTitle: "Каталог товаров",
    catalogText: "Сначала выберите раздел, а затем нужную подкатегорию.",
    professionalCatalog: "ПРОФЕССИОНАЛЬНЫЙ КАТАЛОГ",
    chemistry: "Химия",
    inventory: "Инвентарь для химчистки",
    equipment: "Оборудование",
    chemistryHint: "Профессиональные средства для мебели, ковров и салона авто",
    inventoryHint: "Щётки, распылители, микрофибры и рабочие аксессуары",
    equipmentHint: "Техника для химчистки мебели, авто и мойки окон",
    videosHint: "Практические объяснения о химии и оборудовании",
    setsHint: "Собранные комплекты для быстрого старта",
    trainingHint: "Учебные материалы и программы мастера",
    equipmentCatalog: "Оборудование для химчистки мебели и авто",
    videoExplanations: "Видеообъяснения",
    starterSets: "Готовые стартовые наборы химии",
    prespray: "Пре-спреи",
    detergents: "Основные моющие средства",
    acidRinses: "Кислотные ополаскиватели",
    stainRemovers: "Пятновыводители",
    odorNeutralizers: "Нейтрализаторы запахов",
    carChemistry: "Средства для химчистки авто",
    furnitureEquipment: "Для химчистки мебели и авто",
    windowEquipment: "Для мойки окон",
    chemistryVideos: "О химии",
    equipmentVideos: "Об оборудовании и мойке окон",
    sectionSoon:
      "Этот раздел уже подготовлен в структуре сайта. Товары и материалы добавим на следующем этапе.",
    backToAll: "Показать все товары",
    available: "В наличии",
    low: "Заканчивается",
    waiting: "Ожидаем поставку",
    from: "от",
    size: "Фасовка",
    add: "Добавить в корзину",
    added: "Добавлено",
    details: "Подробнее",
    loading: "Загружаем каталог…",
    fullDescription: "О товаре",
    perKg: "кг",
    perL: "л",
    bulkSaving: "выгоднее",
    boughtTogether: "С этим средством обычно берут",
    addShort: "+ Добавить",
    addOneMore: "Добавить ещё",
    inCartShort: "В корзине:",
    checkoutShort: "Оформить",
    cartTitle: "Ваша корзина",
    cartEmpty: "Корзина пока пуста",
    cartHint: "Корзина сохраняется на этом устройстве 30 дней.",
    clear: "Очистить корзину",
    total: "Итого",
    continue: "Продолжить выбор",
    close: "Закрыть",
    remove: "Удалить",
    checkout: "Оформить заказ",
    checkoutTitle: "Данные для заказа",
    name: "Имя и фамилия",
    phone: "Номер телефона",
    telegram: "Telegram",
    telegramUsername: "Ваш Telegram",
    telegramUsernamePlaceholder: "@username",
    telegramUsernameHint: "Где найти: Telegram → Настройки → Имя пользователя.",
    telegramUsernameInvalid: "Укажите корректное имя пользователя Telegram, например @username.",
    contactMethod: "Где вам удобнее ответить?",
    contactPhoneCall: "Звонок",
    contactHintOther: "Виталий напишет вам на этот номер.",
    deliveryCountry: "Страна доставки",
    otherCountry: "Другая страна",
    deliveryNote: "Способ и стоимость доставки Виталий согласует с вами после заявки.",
    invoice: "Нужна фактура (faktura VAT / invoice)",
    invoiceDetails: "Название фирмы и NIP / VAT",
    invoiceDetailsPlaceholder: "Напр.: CleanPro Sp. z o.o., NIP 1234567890",
    invoiceRequired: "Укажите название фирмы и NIP / VAT для фактуры.",
    comment: "Комментарий (необязательно)",
    commentPlaceholder: "Напр.: нужно до пятницы, или вопрос по товару",
    orderSuccessTextOther: "Мы получили вашу заявку. Виталий свяжется с вами в ближайшее время по указанному контакту.",
    telegramVerifyTitle: "Подтверждение Telegram",
    telegramVerifyText:
      "Telegram откроется внизу экрана. Разверните его и выполните 3 коротких шага:",
    telegramVerifyStepStart: "Нажмите синюю кнопку Start.",
    telegramVerifyStepPhone: "Нажмите «Поделиться номером Telegram».",
    telegramVerifyStepReturn: "В боте нажмите «Продолжить оформление».",
    telegramVerifyButton: "Открыть Telegram и нажать START",
    telegramOpening: "Открываем Telegram…",
    telegramWaiting: "Ожидаем подтверждение в Telegram…",
    telegramReopen: "Ещё не подтвердили? Открыть бота повторно",
    telegramVerified: "Telegram подтверждён",
    telegramRestart: "Подтвердить ещё раз",
    telegramRequired: "Сначала подтвердите Telegram через бота.",
    delivery: "Способ доставки",
    post: "InPost — почтомат",
    courier: "Курьер InPost / DHL",
    pickup: "Самовывоз",
    agreeDelivery: "Согласовать с менеджером",
    country: "Страна",
    city: "Город",
    destination: "Отделение почты или адрес",
    sendOrder: "Отправить заказ",
    sending: "Отправляем…",
    orderSuccess: "Заказ успешно отправлен",
    orderSuccessText:
      "Мы получили ваш заказ. Сейчас откроется чат с Виталием в Telegram.",
    contactVitalii: "Открыть чат с Виталием",
    telegramMessage:
      "Добрый день! Я сформировал корзину на сайте и хочу оформить заказ.",
    closeSuccess: "Закрыть",
    orderError: "Не удалось отправить заказ. Попробуйте ещё раз.",
    orderSetupError: "Заказ не передался менеджеру. Проверьте настройки Telegram-группы в Netlify.",
    orderProductError: "Один из товаров или выбранных объёмов уже недоступен. Вернитесь в корзину и обновите выбор.",
    required: "Заполните обязательные поля.",
    backToCart: "Вернуться в корзину",
    trainingTitle: "Курс по профессиональной химчистке",
    trainingText:
      "Практическое обучение Виталия: работа с химией, оборудованием и сложными загрязнениями.",
    openCourse: "Перейти на страницу курса",
    followMaster: "Виталий в соцсетях",
    contactsText: "Видео, практические советы и рабочие примеры из химчистки.",
    videoLibrary: "База практических видео",
    videoTitle: "Смотрите, как мастер работает с химией и оборудованием",
    videoText:
      "Короткие объяснения без лишней теории: выбор средства, правильное разведение, техника работы и типичные ошибки.",
    videoChemistryText:
      "Применение средств, готовые наборы, пропорции и работа со сложными пятнами.",
    videoEquipmentText:
      "Настройка техники, уход за оборудованием и практические приёмы.",
    openYoutube: "Перейти на YouTube-канал",
    watchVideo: "Смотреть видео",
    closeVideo: "Закрыть видео",
    quickSearchTitle: "Найти товар",
    quickSearchHint: "Название, бренд или пятно: энзим, моча, кофе…",
    searchButton: "Найти",
    searchProducts: "Поиск: название, бренд или тип пятна",
    clearSearch: "Очистить поиск",
    shareProduct: "Поделиться",
    linkCopied: "Ссылка скопирована",
    askVitalii: "Спросить Виталия об этом товаре",
    askVitaliiText: "Здравствуйте! Хочу спросить о товаре",
    showAllResults: "Показать все результаты",
    nothingFound: "Ничего не нашли?",
    askInTelegram: "Напишите Виталию в Telegram →",
    shownProducts: "Показано",
    ofProducts: "из",
    productsWord: "товаров",
    openFullCatalog: "Посмотреть весь каталог",
    showMoreProducts: "Показать ещё товары",
    noProducts: "По этому запросу товары не найдены",
  },
};

function Icon({ name }: { name: string }) {
  const icons: Record<string, React.ReactNode> = {
    urine: (
      <>
        <path d="M12 2S6 9 6 14a6 6 0 0 0 12 0c0-5-6-12-6-12Z" />
        <path d="M9 15c.7 1.6 1.8 2.3 3.4 2.1" />
      </>
    ),
    blood: <path d="M12 2S6 9.2 6 14a6 6 0 0 0 12 0c0-4.8-6-12-6-12Z" />,
    grease: (
      <>
        <path d="m7 4 2 3-3 2 3 2-2 4 4-1 2 4 2-4 4 1-2-4 3-2-4-1-1-4-3 2Z" />
      </>
    ),
    drinks: (
      <>
        <path d="M6 3h9l-1 8a4 4 0 0 1-7 0L6 3Z" />
        <path d="M10.5 14v7M7 21h7" />
      </>
    ),
    pets: (
      <>
        <circle cx="7" cy="8" r="2" />
        <circle cx="17" cy="8" r="2" />
        <circle cx="4" cy="13" r="2" />
        <circle cx="20" cy="13" r="2" />
        <path d="M8 20c-3-2-2-7 4-7s7 5 4 7c-2 2-6 2-8 0Z" />
      </>
    ),
    unsure: (
      <>
        <circle cx="12" cy="12" r="9" />
        <path d="M9.8 9a2.4 2.4 0 1 1 3.5 2.1c-1 .5-1.3 1.2-1.3 2.2M12 17h.01" />
      </>
    ),
    trustChecked: (
      <>
        <circle cx="12" cy="12" r="9" />
        <path d="m8 12 2.6 2.7L16.5 9" />
      </>
    ),
    trustSimple: (
      <>
        <circle cx="12" cy="12" r="9" />
        <path d="M12 10.8v5M12 7.5h.01" />
      </>
    ),
    trustDelivery: (
      <>
        <path d="M3 6h11v10H3zM14 9h3l3 3v4h-6z" />
        <circle cx="7" cy="18" r="2" />
        <circle cx="17" cy="18" r="2" />
      </>
    ),
  };
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      {icons[name]}
    </svg>
  );
}

export default function Home() {
  const [lang, setLang] = useState<Language>("ua");
  const currency: Currency = "PLN";
  const [eurRate, setEurRate] = useState(DEFAULT_EUR_RATE);
  const [category, setCategory] = useState("all");
  const [subCategory, setSubCategory] = useState("all");
  const [problem, setProblem] = useState("all");
  const [cart, setCart] = useState<CartItem[]>([]);
  const [cartHydrated, setCartHydrated] = useState(false);
  const [cartOpen, setCartOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [telegramResume, setTelegramResume] = useState<TelegramResume | null>(null);
  const [orderComplete, setOrderComplete] = useState<false | ContactMethod>(false);
  const [toast, setToast] = useState("");
  const [products, setProducts] = useState<Product[]>([]);
  const [bundles, setBundles] = useState<Bundle[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [search, setSearch] = useState("");
  const [visibleCount, setVisibleCount] = useState(8);
  const [fullCatalogOpen, setFullCatalogOpen] = useState(false);
  const t = copy[lang];

  useEffect(() => {
    const savedLanguage = localStorage.getItem(
      "cleantapi-language",
    ) as Language | null;
    // Restore browser-only preferences after hydration.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (savedLanguage === "ua" || savedLanguage === "ru")
      setLang(savedLanguage);
    try {
      const cachedRate = JSON.parse(
        localStorage.getItem(EUR_RATE_KEY) || "null",
      ) as { rate?: number } | null;
      if (cachedRate?.rate && cachedRate.rate > 3 && cachedRate.rate < 6)
        setEurRate(cachedRate.rate);
    } catch {
      localStorage.removeItem(EUR_RATE_KEY);
    }
    try {
      const saved = JSON.parse(localStorage.getItem(CART_KEY) || "null");
      if (saved?.expiresAt > Date.now() && Array.isArray(saved.items))
        setCart(saved.items);
      else localStorage.removeItem(CART_KEY);
    } catch {
      localStorage.removeItem(CART_KEY);
    }
    const resumeValue = new URLSearchParams(window.location.search).get("telegram_resume")
      || window.location.hash.replace(/^#tg=/, "");
    const resumeMatch = resumeValue?.match(/^([A-Za-z0-9_-]{20,40})\.([A-Za-z0-9_-]{40,60})$/);
    if (resumeMatch) {
      const [, flowToken, resumeToken] = resumeMatch;
      setCartOpen(true);
      setCheckoutOpen(true);
      fetch(`/api/telegram-verification?flow=${encodeURIComponent(flowToken)}`, {
        headers: { "x-verification-resume": resumeToken },
      })
        .then((response) => response.ok ? response.json() : Promise.reject(new Error("resume")))
        .then((result: Omit<TelegramResume, "flowToken" | "resumeToken">) => {
          if (result.status !== "verified") throw new Error("resume");
          const restoredItems = Array.isArray(result.draft?.items)
            ? result.draft.items.filter((item) => item?.productId && item?.size && Number(item.qty) > 0)
            : [];
          if (restoredItems.length) setCart(restoredItems);
          setTelegramResume({ flowToken, resumeToken, ...result, status: "verified" });
          const cleanUrl = new URL(window.location.href);
          cleanUrl.searchParams.delete("telegram_resume");
          cleanUrl.hash = "";
          window.history.replaceState(null, "", `${cleanUrl.pathname}${cleanUrl.search}`);
        })
        .catch(() => {});
    }
    setCartHydrated(true);
    fetch(`/api/products`)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error("catalog"))))
      .then((rows) => {
        if (!Array.isArray(rows)) return;
        const activeRows = rows.filter(
          (row) => row.active !== false && row.active !== "false",
        );
        setProducts(
          activeRows
            .filter(
              (row) => row.category !== "sets" && row.product_type !== "bundle",
            )
            .map(mapProduct),
        );
        setBundles(
          activeRows
            .filter(
              (row) => row.category === "sets" || row.product_type === "bundle",
            )
            .map(mapBundle),
        );
      })
      .catch(() => {})
      .finally(() => setLoading(false));
    fetch("/api/exchange-rate")
      .then((response) =>
        response.ok
          ? response.json()
          : Promise.reject(new Error("exchange-rate")),
      )
      .then((result: { rate?: number; effectiveDate?: string }) => {
        const rate = Number(result.rate);
        if (rate > 3 && rate < 6) {
          setEurRate(rate);
          localStorage.setItem(
            EUR_RATE_KEY,
            JSON.stringify({
              rate,
              effectiveDate: result.effectiveDate || "",
              savedAt: Date.now(),
            }),
          );
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    localStorage.setItem("cleantapi-language", lang);
  }, [lang]);
  useEffect(() => {
    if (!cartHydrated) return;
    if (cart.length)
      localStorage.setItem(
        CART_KEY,
        JSON.stringify({ items: cart, expiresAt: Date.now() + CART_TTL }),
      );
    else localStorage.removeItem(CART_KEY);
  }, [cart, cartHydrated]);

  const searchIndex = useMemo(
    () => new Map(products.map((p) => [p.id, productSearchIndex(p)])),
    [products],
  );
  const filtered = useMemo(() => {
    const tokens = searchTokens(search);
    const matches = products.filter((p) => {
        const sectionMatch =
          category === "all" ||
          (category === "chemistry" && p.category === "chemistry") ||
          (category === "inventory" &&
            ["tools", "accessories"].includes(p.category)) ||
          (category === "equipment" &&
            ((subCategory === "windowEquipment" &&
              p.category === "window-equipment") ||
              (subCategory !== "windowEquipment" &&
                p.category === "equipment")));
        const brandIds = BRAND_PRODUCT_IDS[subCategory];
        const subMatch =
          category !== "chemistry" ||
          subCategory === "all" ||
          (brandIds
            ? brandIds.includes(p.id)
            : p.chemistryGroups.includes(subCategory));
        const entry = searchIndex.get(p.id);
        const searchMatch =
          !tokens.length || (entry ? matchesSearch(entry, tokens) : false);
        return (
          sectionMatch &&
          subMatch &&
          searchMatch &&
          (problem === "all" ||
            problem === "unsure" ||
            p.problem.includes(problem))
        );
      });
    return matches.sort((a, b) => {
      const availabilityDifference =
        Number(a.status !== "available") - Number(b.status !== "available");
      if (availabilityDifference) return availabilityDifference;

      if (tokens.length) {
        // Products whose name or brand matches go before description-only matches.
        const ea = searchIndex.get(a.id);
        const eb = searchIndex.get(b.id);
        const relevance =
          (eb ? titleScore(eb, tokens) : 0) - (ea ? titleScore(ea, tokens) : 0);
        if (relevance) return relevance;
      }

      const isMainProductList =
        problem === "all" &&
        !search.trim() &&
        (category === "all" ||
          (category === "chemistry" && subCategory === "all"));

      if (isMainProductList) {
        const featuredA = ALL_PRODUCTS_FEATURED_IDS.indexOf(a.id);
        const featuredB = ALL_PRODUCTS_FEATURED_IDS.indexOf(b.id);
        if (featuredA !== -1 || featuredB !== -1) {
          if (featuredA === -1) return 1;
          if (featuredB === -1) return -1;
          return featuredA - featuredB;
        }

        const deprioritizedA = ALL_PRODUCTS_DEPRIORITIZED_IDS.indexOf(a.id);
        const deprioritizedB = ALL_PRODUCTS_DEPRIORITIZED_IDS.indexOf(b.id);
        if (deprioritizedA !== -1 || deprioritizedB !== -1) {
          if (deprioritizedA === -1) return -1;
          if (deprioritizedB === -1) return 1;
          return deprioritizedA - deprioritizedB;
        }
      }
      return 0;
    });
  }, [products, searchIndex, category, subCategory, problem, search]);
  const visibleProducts = filtered.slice(0, visibleCount);

  // Product links: opening a card puts ?product=<id> in the address, so the
  // link can be shared and the phone's Back button closes the card.
  const productPushedRef = useRef(false);
  const productUrl = (id: string | null) => {
    const url = new URL(window.location.href);
    if (id) url.searchParams.set("product", id);
    else url.searchParams.delete("product");
    url.hash = "";
    return `${url.pathname}${url.search}`;
  };
  const openProduct = useCallback((product: Product) => {
    setSelectedProduct(product);
    const current = new URLSearchParams(window.location.search).get("product");
    if (current === product.id) return;
    if (productPushedRef.current) {
      window.history.replaceState({ product: product.id }, "", productUrl(product.id));
    } else {
      window.history.pushState({ product: product.id }, "", productUrl(product.id));
      productPushedRef.current = true;
    }
  }, []);
  const closeProduct = useCallback(() => {
    if (productPushedRef.current) {
      productPushedRef.current = false;
      window.history.back();
    } else {
      window.history.replaceState(null, "", productUrl(null));
    }
    setSelectedProduct(null);
  }, []);
  useEffect(() => {
    const onPop = () => {
      const id = new URLSearchParams(window.location.search).get("product");
      const found = id ? products.find((p) => p.id === id) : undefined;
      productPushedRef.current = false;
      setSelectedProduct(found || null);
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, [products]);
  const initialProductOpenedRef = useRef(false);
  useEffect(() => {
    if (initialProductOpenedRef.current || !products.length) return;
    initialProductOpenedRef.current = true;
    const id = new URLSearchParams(window.location.search).get("product");
    const found = id ? products.find((p) => p.id === id) : undefined;
    // Opening a shared link: show that product's card right away.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (found) setSelectedProduct(found);
  }, [products]);

  // Suggestions under the hero search field.
  const [suggestOpen, setSuggestOpen] = useState(false);
  const suggestions = useMemo(() => {
    const tokens = searchTokens(search);
    if (!tokens.length) return [];
    return products
      .filter((p) => {
        const entry = searchIndex.get(p.id);
        return entry ? matchesSearch(entry, tokens) : false;
      })
      .sort((a, b) => {
        const availability =
          Number(a.status === "waiting") - Number(b.status === "waiting");
        if (availability) return availability;
        const ea = searchIndex.get(a.id);
        const eb = searchIndex.get(b.id);
        return (eb ? titleScore(eb, tokens) : 0) - (ea ? titleScore(ea, tokens) : 0);
      });
  }, [products, searchIndex, search]);
  const bundleProducts = useMemo<Product[]>(
    () =>
      bundles.map((bundle) => ({
        id: bundle.id,
        name: bundle.title.ua,
        nameRu: bundle.title.ru,
        brand: lang === "ua" ? "Готовий набір" : "Готовый набор",
        image:
          products.find((p) => p.id === bundle.items[0]?.productId)?.image ||
          "",
        images: [],
        category: "sets",
        problem: [],
        price: bundle.price,
        sizes: [
          { label: lang === "ua" ? "1 набір" : "1 набор", price: bundle.price },
        ],
        status: "available",
        description: bundle.description,
        fullDescription: bundle.description,
        chemistryGroups: [],
      })),
    [products, bundles, lang],
  );
  const orderProducts = useMemo(
    () => [...products, ...bundleProducts],
    [products, bundleProducts],
  );
  const count = cart.reduce((sum, item) => sum + item.qty, 0);
  const total = cart.reduce((sum, item) => {
    const product = orderProducts.find((p) => p.id === item.productId);
    const unit =
      product?.sizes.find((v) => v.label === item.size)?.price ||
      product?.price ||
      0;
    return sum + unit * item.qty;
  }, 0);

  const add = (product: Product, size: string) => {
    if (product.status === "waiting") return;
    setCart((prev) => {
      const found = prev.find(
        (i) => i.productId === product.id && i.size === size,
      );
      return found
        ? prev.map((i) => (i === found ? { ...i, qty: i.qty + 1 } : i))
        : [...prev, { productId: product.id, size, qty: 1 }];
    });
    setToast(t.added);
    setTimeout(() => setToast(""), 1400);
  };
  const changeQty = (item: CartItem, delta: number) =>
    setCart((prev) =>
      prev
        .map((i) => (i === item ? { ...i, qty: i.qty + delta } : i))
        .filter((i) => i.qty > 0),
    );
  const changeProductQty = (productId: string, size: string, delta: number) =>
    setCart((prev) =>
      prev
        .map((item) =>
          item.productId === productId && item.size === size
            ? { ...item, qty: item.qty + delta }
            : item,
        )
        .filter((item) => item.qty > 0),
    );
  const jumpCatalog = () =>
    document.getElementById("catalog")?.scrollIntoView({ behavior: "smooth" });
  const jumpResults = () =>
    document
      .getElementById("catalog-results")
      ?.scrollIntoView({ behavior: "auto", block: "start" });
  const jumpVideoLibrary = () =>
    document
      .getElementById("video-library")
      ?.scrollIntoView({ behavior: "smooth", block: "start" });
  const updateQuickSearch = (value: string) => {
    setSearch(value);
    setCategory("all");
    setSubCategory("all");
    setProblem("all");
    setVisibleCount(12);
    setFullCatalogOpen(true);
  };
  const submitQuickSearch = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSuggestOpen(false);
    if (!search.trim()) return;
    window.setTimeout(() => {
      window.location.hash = "catalog-results";
      document
        .getElementById("catalog-results")
        ?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 80);
  };
  const selectProblem = (id: string) => {
    setProblem(id);
    setCategory("all");
    setSearch("");
    setVisibleCount(12);
    setFullCatalogOpen(true);
    window.setTimeout(() => {
      window.location.hash = "catalog-results";
      jumpResults();
    }, 320);
  };
  const selectCategory = (id: string) => {
    setCategory(id);
    setSubCategory("all");
    setProblem("all");
    setSearch("");
    setVisibleCount(12);
    setFullCatalogOpen(true);
    setMobileMenuOpen(false);
    window.setTimeout(() => {
      window.location.hash = "catalog-results";
      jumpResults();
    }, 320);
  };
  const selectVideoType = (id: "chemistryVideos" | "equipmentVideos") => {
    setSubCategory(id);
    window.setTimeout(jumpVideoLibrary, 60);
  };

  return (
    <main className={count > 0 ? "has-floating-cart" : ""}>
      <header className="site-header">
        <div className="container nav">
          <button
            className="brand"
            onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
            aria-label="CleanTapi — на початок"
          >
            <img src="/cleantapi-logo.png" alt="CleanTapi" />
          </button>
          <nav>
            <button onClick={jumpCatalog}>{t.catalog}</button>
            <button onClick={() => selectCategory("sets")}>{t.sets}</button>
            <button onClick={() => selectCategory("videos")}>{t.videos}</button>
            <button onClick={() => selectCategory("training")}>
              {t.training}
            </button>
          </nav>
          <div className="nav-actions">
            <div className="language" aria-label="Language">
              <button
                className={lang === "ua" ? "active" : ""}
                onClick={() => setLang("ua")}
              >
                UA
              </button>
              <span>/</span>
              <button
                className={lang === "ru" ? "active" : ""}
                onClick={() => setLang("ru")}
              >
                RU
              </button>
            </div>
            <button
              className="mobile-menu-button"
              onClick={() => setMobileMenuOpen((open) => !open)}
              aria-expanded={mobileMenuOpen}
              aria-label={mobileMenuOpen ? "Закрити меню" : "Відкрити меню"}
            >
              <span></span>
              <span></span>
              <span></span>
            </button>
            <button
              className="cart-button"
              onClick={() => setCartOpen(true)}
              aria-label={t.cart}
            >
              <span className="cart-symbol">⌑</span>
              <span>{t.cart}</span>
              <b>{count}</b>
            </button>
          </div>
        </div>
      </header>
      {mobileMenuOpen && (
        <nav className="mobile-nav" aria-label="Мобільне меню">
          <button
            onClick={() => {
              setMobileMenuOpen(false);
              jumpCatalog();
            }}
          >
            {t.catalog}
            <span>→</span>
          </button>
          <button onClick={() => selectCategory("sets")}>
            {t.sets}
            <span>→</span>
          </button>
          <button onClick={() => selectCategory("videos")}>
            {t.videos}
            <span>→</span>
          </button>
          <button onClick={() => selectCategory("training")}>
            {t.training}
            <span>→</span>
          </button>
        </nav>
      )}

      <section className="hero">
        <div className="container hero-grid">
          <div className="hero-copy">
            <p className="eyebrow">{t.eyebrow}</p>
            <h1>{t.hero}</h1>
            <p className="hero-text">{t.heroText}</p>
            <div className="hero-search-block">
              <strong>{t.quickSearchTitle}</strong>
              <form className="hero-search" onSubmit={submitQuickSearch}>
                <label>
                  <span className="sr-only">{t.quickSearchHint}</span>
                  <input
                    type="search"
                    value={search}
                    onChange={(event) => {
                      updateQuickSearch(event.target.value);
                      setSuggestOpen(true);
                    }}
                    onFocus={() => setSuggestOpen(true)}
                    onBlur={() => window.setTimeout(() => setSuggestOpen(false), 150)}
                    onKeyDown={(event) => {
                      if (event.key === "Escape") setSuggestOpen(false);
                    }}
                    placeholder={t.quickSearchHint}
                    autoComplete="off"
                    aria-autocomplete="list"
                    aria-expanded={suggestOpen && Boolean(search.trim())}
                  />
                </label>
                {search && (
                  <button
                    type="button"
                    className="hero-search-clear"
                    aria-label={t.clearSearch}
                    title={t.clearSearch}
                    onClick={() => updateQuickSearch("")}
                  >
                    ×
                  </button>
                )}
                <button type="submit" className="hero-search-submit">
                  {t.searchButton} <span>→</span>
                </button>
                {suggestOpen && search.trim() && !loading && (
                  <div className="search-suggest" role="listbox">
                    {suggestions.length ? (
                      <>
                        {suggestions.slice(0, 6).map((p) => (
                          <button
                            key={p.id}
                            type="button"
                            role="option"
                            aria-selected="false"
                            className="search-suggest-item"
                            onMouseDown={(event) => event.preventDefault()}
                            onClick={() => {
                              setSuggestOpen(false);
                              openProduct(p);
                            }}
                          >
                            <img src={p.image} alt="" loading="lazy" />
                            <span>
                              <strong>{productName(p, lang)}</strong>
                              <small>{p.brand}</small>
                            </span>
                            <em>{money(p.sizes[0]?.price || p.price, currency, eurRate)}</em>
                          </button>
                        ))}
                        <button
                          type="submit"
                          className="search-suggest-all"
                          onMouseDown={(event) => event.preventDefault()}
                        >
                          {t.showAllResults} ({suggestions.length}) →
                        </button>
                      </>
                    ) : (
                      <a
                        className="search-suggest-empty"
                        href={`https://t.me/Vitaliiivanovich?text=${encodeURIComponent(search.trim())}`}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        <span>{t.nothingFound}</span>
                        <strong>{t.askInTelegram}</strong>
                      </a>
                    )}
                  </div>
                )}
              </form>
            </div>
            <div className="hero-buttons">
              <button className="primary" onClick={jumpCatalog}>
                {t.openCatalog} <span>→</span>
              </button>
              <button
                className="secondary"
                onClick={() =>
                  document
                    .getElementById("problems")
                    ?.scrollIntoView({ behavior: "smooth" })
                }
              >
                {t.choose} <span>→</span>
              </button>
            </div>
            <div className="trust">
              <span>
                <Icon name="trustChecked" />
                {t.checked}
              </span>
              <span>
                <Icon name="trustSimple" />
                {t.simple}
              </span>
              <span>
                <Icon name="trustDelivery" />
                {t.europe}
              </span>
            </div>
          </div>
          <div className="hero-photo">
            <div className="hero-products">
              <img
                src="/products/hero-global-power-blast-clean.png?v=20260808-4"
                alt="Global Power Blast"
              />
              <img
                src="/products/hero-chemspec-cotton-clean.png?v=20260808-4"
                alt="Chemspec Powdered Cotton Upholstery Cleaner"
              />
              <img
                src="/products/hero-global-acid-ocean-clean.png?v=20260808-4"
                alt="Global Acid Ocean"
              />
            </div>
            <div className="expert-stamp">
              ✓<span>{t.checked}</span>
            </div>
          </div>
        </div>
      </section>

      <section className="shop-entry container" id="catalog">
        <div className="catalog-top">
          <div>
            <p className="eyebrow">{t.professionalCatalog}</p>
            <h2>{t.catalogTitle}</h2>
            <p>
              {lang === "ua"
                ? "Оберіть потрібний розділ — покажемо товари без зайвих кроків."
                : "Выберите нужный раздел — покажем товары без лишних шагов."}
            </p>
          </div>
        </div>
        <div className="catalog-directory">
          {(
            [
              { id: "chemistry", label: "chemistry" },
              { id: "sets", label: "starterSets" },
              { id: "inventory", label: "inventory" },
              { id: "equipment", label: "equipmentCatalog" },
            ] as const
          ).map(({ id, label }, index) => (
            <button
              key={id}
              className={category === id ? "active" : ""}
              onClick={() => selectCategory(id)}
            >
              <span>0{index + 1}</span>
              <strong>{t[label]}</strong>
              <small>{t[`${id}Hint` as keyof typeof t]}</small>
              <b>→</b>
            </button>
          ))}
        </div>
      </section>

      <section className="problems-wrap">
        <div className="problems container" id="problems">
          <div className="section-heading">
            <div>
              <p className="eyebrow">
                {lang === "ua" ? "НЕ ЗНАЄТЕ, ЩО ОБРАТИ?" : "НЕ ЗНАЕТЕ, ЧТО ВЫБРАТЬ?"}
              </p>
              <h2>
                {lang === "ua"
                  ? "Оберіть тип забруднення"
                  : "Выберите тип загрязнения"}
              </h2>
              <p>{t.problemText}</p>
            </div>
            <span>
              {lang === "ua" ? "2 хвилини на вибір" : "2 минуты на выбор"}
            </span>
          </div>
          <div className="problem-grid">
            {["urine", "blood", "grease", "drinks"].map((id) => (
              <button
                key={id}
                className={problem === id ? "selected" : ""}
                onClick={() => selectProblem(id)}
              >
                <Icon name={id} />
                <span>{t[id as keyof typeof t]}</span>
                <b>→</b>
              </button>
            ))}
            <a
              className="problem-contact"
              href="https://t.me/Vitaliiivanovich"
              target="_blank"
              rel="noreferrer"
            >
              <Icon name="unsure" />
              <span>{t.unsure}</span>
              <small>{t.unsureContact}</small>
              <b>→</b>
            </a>
          </div>
        </div>
      </section>

      <section className="catalog-section">
        <div className="container">
          {category === "chemistry" && (
            <>
              <div className="subcategory-panel">
                <span>{t.chemistry}</span>
                <div>
                  {[
                    "all",
                    "prespray",
                    "detergents",
                    "acidRinses",
                    "stainRemovers",
                    "odorNeutralizers",
                    "carChemistry",
                  ].map((id) => (
                    <button
                      key={id}
                      className={subCategory === id ? "active" : ""}
                      onClick={() => {
                        setSubCategory(id);
                        setVisibleCount(12);
                      }}
                    >
                      {t[id as keyof typeof t]}
                    </button>
                  ))}
                </div>
              </div>
              <div className="subcategory-panel brand-panel">
                <span>{lang === "ua" ? "Бренди" : "Бренды"}</span>
                <div>
                  {[
                    { id: "brandGlobal", label: "Global" },
                    { id: "brandChemspec", label: "Chemspec" },
                    { id: "brandWorldOfClean", label: "World of Clean" },
                  ].map((item) => (
                    <button
                      key={item.id}
                      className={subCategory === item.id ? "active" : ""}
                      onClick={() => {
                        setSubCategory(item.id);
                        setVisibleCount(24);
                      }}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>
            </>
          )}
          {category === "equipment" && (
            <div className="subcategory-panel">
              <span>{t.equipment}</span>
              <div>
                <button
                  className={subCategory !== "windowEquipment" ? "active" : ""}
                  onClick={() => setSubCategory("all")}
                >
                  {t.furnitureEquipment}
                </button>
                <button
                  className={subCategory === "windowEquipment" ? "active" : ""}
                  onClick={() => setSubCategory("windowEquipment")}
                >
                  {t.windowEquipment}
                </button>
              </div>
            </div>
          )}
          {category === "videos" && (
            <div className="subcategory-panel video-tabs">
              <span>{t.videos}</span>
              <div>
                <button
                  className={subCategory !== "equipmentVideos" ? "active" : ""}
                  onClick={() => selectVideoType("chemistryVideos")}
                >
                  {t.chemistryVideos}
                  <b>↓</b>
                </button>
                <button
                  className={subCategory === "equipmentVideos" ? "active" : ""}
                  onClick={() => selectVideoType("equipmentVideos")}
                >
                  {t.equipmentVideos}
                  <b>↓</b>
                </button>
              </div>
            </div>
          )}
          {category !== "all" && (
            <button className="show-all" onClick={() => selectCategory("all")}>
              ← {t.backToAll}
            </button>
          )}
          <div id="catalog-results" className="catalog-results-anchor">
            {loading && <p className="catalog-loading">{t.loading}</p>}
            {category === "training" ? (
              <TrainingPanel t={t} />
            ) : category === "videos" ? (
              <div id="video-library" className="video-library-anchor">
                <VideoLibrary
                  t={t}
                  lang={lang}
                  type={
                    subCategory === "equipmentVideos"
                      ? "equipment"
                      : "chemistry"
                  }
                />
              </div>
            ) : category === "sets" ? (
              <BundleGrid
                bundles={bundles}
                products={products}
                lang={lang}
                t={t}
                currency={currency}
                eurRate={eurRate}
                onAdd={add}
              />
            ) : (
              <>
                {BRAND_PRODUCT_IDS[subCategory] && (
                  <div className="brand-catalog-note">
                    <div>
                      <strong>
                        {lang === "ua"
                          ? `Хімія ${subCategory === "brandWorldOfClean" ? "World of Clean" : subCategory === "brandChemspec" ? "Chemspec" : "Global"}`
                          : `Химия ${subCategory === "brandWorldOfClean" ? "World of Clean" : subCategory === "brandChemspec" ? "Chemspec" : "Global"}`}
                      </strong>
                      <p>
                        {lang === "ua"
                          ? "Якщо потрібного засобу або об’єму немає у списку, уточніть наявність у приватних повідомленнях."
                          : "Если нужного средства или объёма нет в списке, уточните наличие в личных сообщениях."}
                      </p>
                    </div>
                    <a
                      href="https://t.me/Vitaliiivanovich"
                      target="_blank"
                      rel="noreferrer"
                    >
                      Telegram →
                    </a>
                  </div>
                )}
                <div className="catalog-tools">
                  <label className="catalog-search">
                    <span className="sr-only">{t.searchProducts}</span>
                    <input
                      type="search"
                      value={search}
                      onChange={(event) => {
                        setSearch(event.target.value);
                        setVisibleCount(12);
                        setFullCatalogOpen(true);
                      }}
                      placeholder={t.searchProducts}
                    />
                    {search && (
                      <button
                        type="button"
                        className="clear-search"
                        aria-label={t.clearSearch}
                        title={t.clearSearch}
                        onClick={() => {
                          setSearch("");
                          setVisibleCount(12);
                        }}
                      >
                        ×
                      </button>
                    )}
                  </label>
                  <p>
                    {t.shownProducts}{" "}
                    <strong>
                      {Math.min(visibleProducts.length, filtered.length)}
                    </strong>{" "}
                    {t.ofProducts} <strong>{filtered.length}</strong>{" "}
                    {t.productsWord}
                  </p>
                </div>
                <p className="currency-note">
                  {lang === "ua"
                    ? `Усі ціни показані в злотих та орієнтовно в євро за курсом NBP: 1 € = ${eurRate.toFixed(4)} zł.`
                    : `Все цены показаны в злотых и ориентировочно в евро по курсу NBP: 1 € = ${eurRate.toFixed(4)} zł.`}
                </p>
                {filtered.length ? (
                  <div className="product-grid">
                    {visibleProducts.map((p) => (
                      <ProductCard
                        key={p.id}
                        product={p}
                        lang={lang}
                        t={t}
                        cart={cart}
                        currency={currency}
                        eurRate={eurRate}
                        onAdd={add}
                        onChangeQty={changeProductQty}
                        onDetails={openProduct}
                      />
                    ))}
                  </div>
                ) : (
                  <p className="catalog-empty">{t.noProducts}</p>
                )}
                {filtered.length > visibleProducts.length && (
                  <button
                    className="catalog-more"
                    type="button"
                    onClick={() => {
                      if (!fullCatalogOpen) {
                        setFullCatalogOpen(true);
                        setVisibleCount(12);
                      } else setVisibleCount((count) => count + 12);
                    }}
                  >
                    {fullCatalogOpen ? t.showMoreProducts : t.openFullCatalog}
                    <span>↓</span>
                  </button>
                )}
              </>
            )}
          </div>
        </div>
      </section>

      <section className="safety-notice">
        <div className="container">
          <span aria-hidden="true">!</span>
          <div>
            <strong>
              {lang === "ua"
                ? "Перед використанням обов’язково зробіть тест"
                : "Перед использованием обязательно сделайте тест"}
            </strong>
            <p>
              {lang === "ua"
                ? "Кожен засіб спочатку протестуйте на непомітній ділянці. Лише після цього працюйте на основній поверхні та дотримуйтеся інструкції виробника."
                : "Каждое средство сначала протестируйте на незаметном участке. Только после этого работайте на основной поверхности и соблюдайте инструкцию производителя."}
            </p>
          </div>
        </div>
      </section>

      <section className="shop-guide shop-guide-bottom">
        <div className="container">
          <div className="guide-contact">
            <p>
              {lang === "ua"
                ? "Не знайшли потрібний засіб або об’єм? На сайті представлена не вся продукція — напишіть нам у Telegram."
                : "Не нашли нужное средство или объём? На сайте представлена не вся продукция — напишите нам в Telegram."}
            </p>
            <a
              href="https://t.me/Vitaliiivanovich"
              target="_blank"
              rel="noreferrer"
            >
              {lang === "ua" ? "Написати в Telegram" : "Написать в Telegram"}{" "}
              <span>→</span>
            </a>
          </div>
        </div>
      </section>

      <section className="shipping-section" aria-labelledby="shipping-title">
        <div className="container">
          <div className="shipping-heading">
            <p className="eyebrow">
              {lang === "ua" ? "ДОСТАВКА ЗАМОВЛЕНЬ" : "ДОСТАВКА ЗАКАЗОВ"}
            </p>
            <h2 id="shipping-title">
              {lang === "ua"
                ? "Відправляємо по Польщі, Європі, UK та Ірландії"
                : "Отправляем по Польше, Европе, UK и Ирландии"}
            </h2>
          </div>
          <div className="shipping-grid">
            <article>
              <span aria-hidden="true">PL</span>
              <div>
                <strong>{lang === "ua" ? "По Польщі" : "По Польше"}</strong>
                <p>
                  {lang === "ua"
                    ? "Поштоматом InPost або кур’єром InPost."
                    : "Почтоматом InPost или курьером InPost."}
                </p>
              </div>
            </article>
            <article>
              <span aria-hidden="true">EU</span>
              <div>
                <strong>{lang === "ua" ? "По Європі" : "По Европе"}</strong>
                <p>
                  {lang === "ua"
                    ? "Кур’єрська доставка DHL, зокрема у Велику Британію та Ірландію."
                    : "Курьерская доставка DHL, в том числе в Великобританию и Ирландию."}
                </p>
              </div>
            </article>
            <article className="shipping-cost">
              <span aria-hidden="true">€</span>
              <div>
                <strong>
                  {lang === "ua" ? "Вартість доставки" : "Стоимость доставки"}
                </strong>
                <p>
                  {lang === "ua"
                    ? "Залежить від країни та ваги посилки — Віталій назве її одразу після заявки. Фактура VAT — за запитом."
                    : "Зависит от страны и веса посылки — Виталий назовёт её сразу после заявки. Фактура VAT — по запросу."}
                </p>
              </div>
            </article>
          </div>
        </div>
      </section>

      <section className="knowledge-band">
        <div className="container knowledge-grid">
          <div>
            <p className="eyebrow">
              {lang === "ua" ? "ДОСВІД МАЙСТРА" : "ОПЫТ МАСТЕРА"}
            </p>
            <h2>
              {lang === "ua"
                ? "Не впевнені, який засіб підійде?"
                : "Не уверены, какое средство подойдет?"}
            </h2>
            <p>
              {lang === "ua"
                ? "Подивіться короткі пояснення або перейдіть до навчання — без складних термінів."
                : "Посмотрите короткие объяснения или перейдите к обучению — без сложных терминов."}
            </p>
          </div>
          <div>
            <button onClick={() => selectCategory("videos")}>
              {t.videos}
              <span>→</span>
            </button>
            <button onClick={() => selectCategory("training")}>
              {t.training}
              <span>→</span>
            </button>
          </div>
        </div>
      </section>

      <footer>
        <div className="container footer-grid">
          <div>
            <strong>{t.followMaster}</strong>
            <p>{t.contactsText}</p>
          </div>
          <SocialLinks />
          <div className="legal-links">
            <a href="/privacy.html">Polityka prywatności</a>
            <a href="/cookies.html">Polityka cookies</a>
            <button type="button" data-cookie-settings>
              {lang === "ua" ? "Налаштування cookies" : "Настройки cookies"}
            </button>
          </div>
          <p className="copyright">© 2026 Vitalii Norov</p>
        </div>
      </footer>

      <CookieConsent lang={lang} />

      {cartOpen && (
        <div
          className="drawer-layer"
          role="presentation"
          onMouseDown={() => setCartOpen(false)}
        >
          <aside
            className="cart-drawer"
            role="dialog"
            aria-modal="true"
            aria-label={t.cartTitle}
            onMouseDown={(e) => e.stopPropagation()}
          >
            <div className="drawer-head">
              <div>
                <h2>{checkoutOpen ? t.checkoutTitle : t.cartTitle}</h2>
                <p>{checkoutOpen ? t.checkout : t.cartHint}</p>
              </div>
              <button
                className="close"
                onClick={() => setCartOpen(false)}
                aria-label={t.close}
              >
                ×
              </button>
            </div>
            {checkoutOpen && cart.length > 0 ? (
              <CheckoutForm
                lang={lang}
                t={t}
                items={cart
                  .map((item): OrderItem | null => {
                    const product = orderProducts.find(
                      (p) => p.id === item.productId,
                    );
                    if (!product) return null;
                    const unitPrice =
                      product.sizes.find((v) => v.label === item.size)?.price ||
                      product.price;
                    return {
                      ...item,
                      name: productName(product, lang),
                      unitPrice,
                    };
                  })
                  .filter((item): item is OrderItem => item !== null)}
                total={total}
                currency={currency}
                eurRate={eurRate}
                initialResume={telegramResume}
                onBack={() => setCheckoutOpen(false)}
                onSuccess={(method) => {
                  setCart([]);
                  setCheckoutOpen(false);
                  setCartOpen(false);
                  setOrderComplete(method);
                }}
              />
            ) : (
              <>
                <div className="cart-items">
                  {cart.length === 0 ? (
                    <div className="empty-cart">
                      <span>⌑</span>
                      <p>{t.cartEmpty}</p>
                      <button onClick={() => setCartOpen(false)}>
                        {t.continue}
                      </button>
                    </div>
                  ) : (
                    cart.map((item) => {
                      const p = orderProducts.find(
                        (x) => x.id === item.productId,
                      );
                      if (!p) return null;
                      const unit =
                        p.sizes.find((v) => v.label === item.size)?.price ||
                        p.price;
                      return (
                        <div
                          className="cart-item"
                          key={`${item.productId}-${item.size}`}
                        >
                          <img src={p.image} alt={productName(p, lang)} />
                          <div>
                            <strong>{productName(p, lang)}</strong>
                            <small>{item.size}</small>
                            <span>{money(unit, currency, eurRate)}</span>
                          </div>
                          <div className="qty">
                            <button onClick={() => changeQty(item, -1)}>
                              −
                            </button>
                            <b>{item.qty}</b>
                            <button onClick={() => changeQty(item, 1)}>
                              +
                            </button>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
                {cart.length > 0 && (
                  <div className="cart-summary">
                    <div>
                      <span>{t.total}</span>
                      <strong>{money(total, currency, eurRate)}</strong>
                    </div>
                    <button
                      className="checkout-button"
                      onClick={() => setCheckoutOpen(true)}
                    >
                      {t.checkout} <span>→</span>
                    </button>
                    <button
                      className="continue secondary-cart"
                      onClick={() => setCartOpen(false)}
                    >
                      {t.continue}
                    </button>
                    <button className="clear" onClick={() => setCart([])}>
                      {t.clear}
                    </button>
                  </div>
                )}
              </>
            )}
          </aside>
        </div>
      )}
      {selectedProduct && (
        <ProductModal
          key={selectedProduct.id}
          product={selectedProduct}
          lang={lang}
          t={t}
          currency={currency}
          eurRate={eurRate}
          allProducts={products}
          onClose={closeProduct}
          onAdd={add}
          onOpen={openProduct}
          onToast={(text) => {
            setToast(text);
            window.setTimeout(() => setToast(""), 1800);
          }}
          cartCount={count}
          cartTotal={money(total, currency, eurRate)}
          onOpenCart={() => {
            closeProduct();
            setCartOpen(true);
          }}
        />
      )}
      {orderComplete && (
        <div
          className="order-success-layer"
          role="presentation"
          onMouseDown={() => setOrderComplete(false)}
        >
          <section
            className="order-success"
            role="dialog"
            aria-modal="true"
            aria-label={t.orderSuccess}
            onMouseDown={(e) => e.stopPropagation()}
          >
            <span className="success-mark">✓</span>
            <p className="eyebrow">{t.orderSuccess}</p>
            <h2>{t.orderSuccess}</h2>
            <p>
              {orderComplete === "telegram"
                ? t.orderSuccessText
                : t.orderSuccessTextOther}
            </p>
            {orderComplete === "telegram" && (
              <a
                href="https://t.me/Vitaliiivanovich"
                target="_blank"
                rel="noreferrer"
              >
                {t.contactVitalii} <span>→</span>
              </a>
            )}
            <button type="button" onClick={() => setOrderComplete(false)}>
              {t.closeSuccess}
            </button>
          </section>
        </div>
      )}
      {count > 0 && !cartOpen && (
        <button
          className="floating-cart"
          type="button"
          onClick={() => setCartOpen(true)}
          aria-label={t.cart}
        >
          <span className="floating-cart-icon">
            <span className="cart-symbol">⌑</span>
            <b>{count}</b>
          </span>
          <span className="floating-cart-copy">
            <strong>
              {count}{" "}
              {lang === "ua"
                ? count === 1
                  ? "товар"
                  : count < 5
                    ? "товари"
                    : "товарів"
                : count === 1
                  ? "товар"
                  : count < 5
                    ? "товара"
                    : "товаров"}
            </strong>
            <small>{money(total, currency, eurRate)}</small>
          </span>
          <span className="floating-cart-action">
            {lang === "ua" ? "Перейти до кошика" : "Перейти в корзину"} →
          </span>
        </button>
      )}
      {toast && <div className="toast">✓ {toast}</div>}
    </main>
  );
}

function SocialLinks() {
  const links = [
    {
      label: "Instagram",
      short: "IG",
      href: "https://www.instagram.com/vitalii_himchistka/",
    },
    {
      label: "YouTube",
      short: "YT",
      href: "https://www.youtube.com/@vitalii_himchistka",
    },
    {
      label: "TikTok",
      short: "TT",
      href: "https://www.tiktok.com/@vitalii_himchistka",
    },
    { label: "Telegram", short: "TG", href: "https://t.me/Vitaliiivanovich" },
  ];
  return (
    <div className="social-links">
      {links.map((link) => (
        <a
          key={link.label}
          href={link.href}
          target="_blank"
          rel="noreferrer"
          aria-label={link.label}
        >
          <span>{link.short}</span>
          {link.label}
        </a>
      ))}
    </div>
  );
}

function TrainingPanel({ t }: { t: typeof copy.ua }) {
  return (
    <section className="training-panel">
      <div>
        <p className="eyebrow">{t.training}</p>
        <h3>{t.trainingTitle}</h3>
        <p>{t.trainingText}</p>
        <a href="https://norov-kurs.pl" target="_blank" rel="noreferrer">
          {t.openCourse} <span>→</span>
        </a>
      </div>
      <div className="training-social">
        <strong>{t.followMaster}</strong>
        <SocialLinks />
      </div>
    </section>
  );
}

function BundleGrid({
  bundles,
  products,
  lang,
  t,
  currency,
  eurRate,
  onAdd,
}: {
  bundles: Bundle[];
  products: Product[];
  lang: Language;
  t: typeof copy.ua;
  currency: Currency;
  eurRate: number;
  onAdd: (product: Product, size: string) => void;
}) {
  return (
    <div className="bundle-grid">
      {bundles.map((bundle) => (
        <BundleCard
          key={bundle.id}
          bundle={bundle}
          products={products}
          lang={lang}
          t={t}
          currency={currency}
          eurRate={eurRate}
          onAdd={onAdd}
        />
      ))}
    </div>
  );
}

function BundleCard({
  bundle,
  products,
  lang,
  t,
  currency,
  eurRate,
  onAdd,
}: {
  bundle: Bundle;
  products: Product[];
  lang: Language;
  t: typeof copy.ua;
  currency: Currency;
  eurRate: number;
  onAdd: (product: Product, size: string) => void;
}) {
  const [slide, setSlide] = useState(0);
  const [expanded, setExpanded] = useState(false);
  const item = bundle.items[slide];
  const sourceProduct = products.find(
    (product) => product.id === item.productId,
  );
  const image = sourceProduct?.image || "";
  const size = lang === "ua" ? "1 набір" : "1 набор";
  const bundleProduct: Product = {
    id: bundle.id,
    name: bundle.title.ua,
    nameRu: bundle.title.ru,
    brand: lang === "ua" ? "Готовий набір" : "Готовый набор",
    image:
      products.find((product) => product.id === bundle.items[0]?.productId)
        ?.image || "",
    images: [],
    category: "sets",
    problem: [],
    price: bundle.price,
    sizes: [{ label: size, price: bundle.price }],
    status: "available",
    description: bundle.description,
    fullDescription: bundle.description,
    chemistryGroups: [],
  };
  const move = (delta: number) =>
    setSlide(
      (current) =>
        (current + delta + bundle.items.length) % bundle.items.length,
    );
  const bundleKind = /unger|вікон|окон/i.test(
    `${bundle.title.ua} ${bundle.title.ru}`,
  )
    ? "window"
    : /стандарт/i.test(bundle.title.ua)
      ? "standard"
      : /експерт/i.test(bundle.title.ua)
        ? "expert"
        : /авто/i.test(bundle.title.ua)
          ? "auto"
          : "start";
  const labels: Record<string, { ua: string; ru: string }> = {
    start: {
      ua: "Для початку роботи · на 8–10 диванів",
      ru: "Для начала работы · на 8–10 диванов",
    },
    standard: {
      ua: "Оптимальний вибір · на 35–45 диванів",
      ru: "Оптимальный выбор · на 35–45 диванов",
    },
    expert: {
      ua: "Розширений професійний комплект",
      ru: "Расширенный профессиональный комплект",
    },
    auto: {
      ua: "Салон, пластик, шкіра та скло",
      ru: "Салон, пластик, кожа и стекло",
    },
    window: {
      ua: "Комплектація під ваші задачі",
      ru: "Комплектация под ваши задачи",
    },
  };
  const visibleItems = expanded ? bundle.items : [];
  useEffect(() => {
    if (!expanded) return;
    const close = (event: KeyboardEvent) =>
      event.key === "Escape" && setExpanded(false);
    document.addEventListener("keydown", close);
    document.body.classList.add("modal-open");
    return () => {
      document.removeEventListener("keydown", close);
      document.body.classList.remove("modal-open");
    };
  }, [expanded]);
  const telegramText =
    lang === "ua"
      ? `Добрий день! Хочу підібрати комплектацію набору «${bundle.title.ua}».`
      : `Добрый день! Хочу подобрать комплектацию набора «${bundle.title.ru}».`;
  return (
    <>
      <article className="bundle-card" onClick={() => setExpanded(true)}>
        <div className="bundle-heading">
          <div className="bundle-kicker">
            <p>{lang === "ua" ? "ГОТОВИЙ КОМПЛЕКТ" : "ГОТОВЫЙ КОМПЛЕКТ"}</p>
            {bundleKind === "standard" && (
              <span>
                {lang === "ua" ? "НАЙПОПУЛЯРНІШИЙ" : "САМЫЙ ПОПУЛЯРНЫЙ"}
              </span>
            )}
          </div>
          <h3>{bundle.title[lang]}</h3>
          <small>{labels[bundleKind][lang]}</small>
        </div>
        <div className="bundle-slider">
          {image && <img src={image} alt={`${item.name}, ${item.amount}`} />}
          <button
            className="bundle-prev"
            type="button"
            onClick={(event) => {
              event.stopPropagation();
              move(-1);
            }}
            aria-label="Назад"
          >
            ‹
          </button>
          <button
            className="bundle-next"
            type="button"
            onClick={(event) => {
              event.stopPropagation();
              move(1);
            }}
            aria-label="Далі"
          >
            ›
          </button>
          <div className="bundle-slide-caption">
            <strong>{item.name}</strong>
            <span>
              {item.amount} × {item.qty || 1}
              {item.pricePln
                ? ` · ${money(item.pricePln, currency, eurRate)}`
                : ""}
            </span>
          </div>
          <div className="bundle-counter">
            {slide + 1} / {bundle.items.length}
          </div>
          <div className="bundle-dots">
            {bundle.items.map((_, index) => (
              <button
                key={index}
                className={index === slide ? "active" : ""}
                type="button"
                aria-label={`${index + 1}`}
                onClick={(event) => {
                  event.stopPropagation();
                  setSlide(index);
                }}
              />
            ))}
          </div>
        </div>
        <div className="bundle-copy">
          <strong className="bundle-price">
            {bundle.customPrice
              ? lang === "ua"
                ? "Ціна залежить від комплектації"
                : "Цена зависит от комплектации"
              : money(bundle.price, currency, eurRate)}
          </strong>
          <p>{bundle.description[lang]}</p>
          <button
            className="bundle-expand"
            type="button"
            aria-haspopup="dialog"
            aria-expanded={expanded}
            onClick={(event) => {
              event.stopPropagation();
              setExpanded(true);
            }}
          >
            <span>
              📦{" "}
              {lang === "ua"
                ? `Опис і склад · ${bundle.items.length} позицій`
                : `Описание и состав · ${bundle.items.length} позиций`}
            </span>
            <b>→</b>
          </button>
          {bundle.customPrice ? (
            <a
              className="bundle-add bundle-contact"
              href={`https://t.me/Vitaliiivanovich?text=${encodeURIComponent(telegramText)}`}
              target="_blank"
              rel="noreferrer"
              onClick={(event) => event.stopPropagation()}
            >
              {lang === "ua"
                ? "Написати для замовлення"
                : "Написать для заказа"}
            </a>
          ) : (
            <button
              className="bundle-add"
              type="button"
              onClick={(event) => {
                event.stopPropagation();
                onAdd(bundleProduct, size);
              }}
            >
              {lang === "ua"
                ? `Додати набір у кошик — ${money(bundle.price, currency, eurRate)}`
                : `Добавить набор в корзину — ${money(bundle.price, currency, eurRate)}`}
            </button>
          )}
        </div>
      </article>
      {expanded && (
        <div
          className="bundle-modal-layer"
          role="presentation"
          onMouseDown={(event) =>
            event.target === event.currentTarget && setExpanded(false)
          }
        >
          <section
            className="bundle-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby={`${bundle.id}-title`}
          >
            <div className="bundle-modal-head">
              <div>
                <p>
                  {lang === "ua"
                    ? "ОПИС І СКЛАД ГОТОВОГО НАБОРУ"
                    : "ОПИСАНИЕ И СОСТАВ ГОТОВОГО НАБОРА"}
                </p>
                <h3 id={`${bundle.id}-title`}>{bundle.title[lang]}</h3>
              </div>
              <button
                type="button"
                onClick={() => setExpanded(false)}
                aria-label={lang === "ua" ? "Закрити" : "Закрыть"}
              >
                ×
              </button>
            </div>
            <p className="bundle-modal-description">
              {bundle.description[lang]}
            </p>
            <ul>
              {visibleItems.map((entry, index) => (
                <li key={`${entry.name}-${index}`}>
                  <span>{entry.name}</span>
                  <b>
                    {entry.amount} × {entry.qty || 1}
                    {entry.pricePln
                      ? ` · ${money(entry.pricePln, currency, eurRate)}`
                      : ""}
                  </b>
                </li>
              ))}
            </ul>
            <div className="bundle-modal-footer">
              <strong>
                {bundle.customPrice
                  ? lang === "ua"
                    ? "За комплектацією"
                    : "По комплектации"
                  : money(bundle.price, currency, eurRate)}
              </strong>
              {bundle.customPrice ? (
                <a
                  href={`https://t.me/Vitaliiivanovich?text=${encodeURIComponent(telegramText)}`}
                  target="_blank"
                  rel="noreferrer"
                >
                  {lang === "ua"
                    ? "Написати для замовлення"
                    : "Написать для заказа"}
                </a>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    onAdd(bundleProduct, size);
                    setExpanded(false);
                  }}
                >
                  {lang === "ua"
                    ? "Додати набір у кошик"
                    : "Добавить набор в корзину"}
                </button>
              )}
            </div>
          </section>
        </div>
      )}
    </>
  );
}

function VideoLibrary({
  t,
  lang,
  type,
}: {
  t: typeof copy.ua;
  lang: Language;
  type: "chemistry" | "equipment";
}) {
  const [activeVideo, setActiveVideo] = useState<VideoItem | null>(null);
  const title = type === "chemistry" ? t.chemistryVideos : t.equipmentVideos;
  const description =
    type === "chemistry" ? t.videoChemistryText : t.videoEquipmentText;
  const visibleVideos = videoItems.filter((video) => video.type === type);
  useEffect(() => {
    if (!activeVideo) return;
    const close = (event: KeyboardEvent) =>
      event.key === "Escape" && setActiveVideo(null);
    document.addEventListener("keydown", close);
    return () => document.removeEventListener("keydown", close);
  }, [activeVideo]);
  return (
    <section className="video-library">
      <div className="video-intro">
        <div>
          <p className="eyebrow">{t.videoLibrary}</p>
          <h3>{t.videoTitle}</h3>
          <p>{t.videoText}</p>
        </div>
        <a
          href="https://www.youtube.com/@vitalii_himchistka"
          target="_blank"
          rel="noreferrer"
        >
          {t.openYoutube} <span>↗</span>
        </a>
      </div>
      <div className="video-topic">
        <span>01</span>
        <div>
          <strong>{title}</strong>
          <p>{description}</p>
        </div>
      </div>
      <div className="video-grid">
        {visibleVideos.map((video) => (
          <article className="video-card" key={video.id}>
            <button
              className="video-card-media"
              type="button"
              onClick={() => setActiveVideo(video)}
              aria-label={`${t.watchVideo}: ${video.title[lang]}`}
            >
              <img
                src={`https://i.ytimg.com/vi/${video.id}/hqdefault.jpg`}
                alt=""
              />
              <span>▶</span>
            </button>
            <div>
              <p>
                {type === "equipment" ? t.equipmentVideos : t.chemistryVideos}
              </p>
              <h4>{video.title[lang]}</h4>
              <button type="button" onClick={() => setActiveVideo(video)}>
                {t.watchVideo} <span>→</span>
              </button>
            </div>
          </article>
        ))}
      </div>
      {activeVideo && (
        <div
          className="video-modal-layer"
          role="presentation"
          onMouseDown={() => setActiveVideo(null)}
        >
          <section
            className="video-modal"
            role="dialog"
            aria-modal="true"
            aria-label={activeVideo.title[lang]}
            onMouseDown={(event) => event.stopPropagation()}
          >
            <div className="video-modal-head">
              <h3>{activeVideo.title[lang]}</h3>
              <button
                type="button"
                onClick={() => setActiveVideo(null)}
                aria-label={t.closeVideo}
              >
                ×
              </button>
            </div>
            <div className="video-frame">
              <iframe
                src={`https://www.youtube-nocookie.com/embed/${activeVideo.id}?autoplay=1&rel=0`}
                title={activeVideo.title[lang]}
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                allowFullScreen
              />
            </div>
          </section>
        </div>
      )}
    </section>
  );
}

function UnitPrice({
  product,
  size,
  t,
  currency,
  eurRate,
}: {
  product: Product;
  size: string;
  t: typeof copy.ua;
  currency: Currency;
  eurRate: number;
}) {
  const info = unitPriceInfo(product, size);
  if (!info || product.sizes.length < 2) return null;
  const perUnit = Math.round(info.perUnit * 100) / 100;
  return (
    <span className="unit-price">
      {money(perUnit, currency, eurRate)} / {info.unit === "kg" ? t.perKg : t.perL}
      {info.saving >= 5 && (
        <span className="saving-badge">
          −{info.saving}% {t.bulkSaving}
        </span>
      )}
    </span>
  );
}

// Professional cleaning works as a system: pre-spray -> detergent -> acid rinse.
const COMPLEMENTARY_GROUPS: Record<string, string[]> = {
  prespray: ["detergents", "acidRinses"],
  detergents: ["prespray", "acidRinses"],
  acidRinses: ["prespray", "detergents"],
  stainRemovers: ["prespray", "acidRinses"],
  odorNeutralizers: ["prespray", "detergents"],
};

function relatedProducts(product: Product, all: Product[]) {
  if (product.category !== "chemistry") return [];
  const wanted = [
    ...new Set(
      product.chemistryGroups.flatMap((g) => COMPLEMENTARY_GROUPS[g] || []),
    ),
  ].filter((g) => !product.chemistryGroups.includes(g));
  const picked: Product[] = [];
  for (const group of wanted) {
    const candidates = all.filter(
      (p) =>
        p.id !== product.id &&
        p.status === "available" &&
        p.category === "chemistry" &&
        p.chemistryGroups.includes(group) &&
        !picked.includes(p),
    );
    // Prefer the same brand, then the shop's featured order.
    candidates.sort(
      (a, b) =>
        Number(b.brand === product.brand) - Number(a.brand === product.brand),
    );
    if (candidates[0]) picked.push(candidates[0]);
    if (picked.length >= 2) break;
  }
  return picked;
}

function ProductCard({
  product,
  lang,
  t,
  cart,
  currency,
  eurRate,
  onAdd,
  onChangeQty,
  onDetails,
}: {
  product: Product;
  lang: Language;
  t: typeof copy.ua;
  cart: CartItem[];
  currency: Currency;
  eurRate: number;
  onAdd: (p: Product, size: string) => void;
  onChangeQty: (productId: string, size: string, delta: number) => void;
  onDetails: (p: Product) => void;
}) {
  const [size, setSize] = useState(product.sizes[0]?.label || "1 шт.");
  const unavailable = product.status === "waiting";
  const hasBakedBackground =
    /\.jpe?g$/i.test(product.image) || /-official\.webp$/i.test(product.image);
  const activePrice =
    product.sizes.find((v) => v.label === size)?.price || product.price;
  const cartQty =
    cart.find((item) => item.productId === product.id && item.size === size)
      ?.qty || 0;
  const name = productName(product, lang);
  return (
    <article
      className={`product-card ${unavailable ? "unavailable" : ""}`}
      onClick={() => onDetails(product)}
    >
      <div className="product-image">
        <img
          className={hasBakedBackground ? "baked-background" : "product-cutout"}
          src={product.image}
          alt={`${product.brand} ${name}`}
        />
        <span className={`status ${product.status}`}>{t[product.status]}</span>
        {product.images.length > 1 && (
          <span className="gallery-count">{product.images.length} фото</span>
        )}
      </div>
      <div className="product-body">
        <p className="brand-label">{product.brand}</p>
        <h3>{name}</h3>
        <p className="description">{product.description[lang]}</p>
        <div className="size-row" onClick={(e) => e.stopPropagation()}>
          <span>{t.size}</span>
          <div>
            {product.sizes.map((s) => (
              <button
                key={s.label}
                className={size === s.label ? "active" : ""}
                onClick={() => setSize(s.label)}
              >
                {s.label}
              </button>
            ))}
          </div>
        </div>
        <div className="price-line">
          <strong>
            {money(activePrice, currency, eurRate)}
          </strong>
          <UnitPrice
            product={product}
            size={size}
            t={t}
            currency={currency}
            eurRate={eurRate}
          />
        </div>
        <div className="product-actions">
          <button
            className="details"
            onClick={(e) => {
              e.stopPropagation();
              onDetails(product);
            }}
          >
            {t.details}
          </button>
          {cartQty > 0 ? (
            <div
              className="card-cart-controls"
              onClick={(e) => e.stopPropagation()}
            >
              <button
                type="button"
                onClick={() => onChangeQty(product.id, size, -1)}
                aria-label={
                  lang === "ua" ? "Зменшити кількість" : "Уменьшить количество"
                }
              >
                −
              </button>
              <span>
                <small>✓ {lang === "ua" ? "У кошику" : "В корзине"}</small>
                <b>{cartQty}</b>
              </span>
              <button
                type="button"
                onClick={() => onChangeQty(product.id, size, 1)}
                aria-label={
                  lang === "ua" ? "Збільшити кількість" : "Увеличить количество"
                }
              >
                +
              </button>
            </div>
          ) : (
            <button
              className="add-button"
              disabled={unavailable}
              onClick={(e) => {
                e.stopPropagation();
                onAdd(product, size);
              }}
            >
              {unavailable ? t.waiting : `+ ${t.add}`}
            </button>
          )}
        </div>
      </div>
    </article>
  );
}

function ProductModal({
  product,
  lang,
  t,
  currency,
  eurRate,
  allProducts,
  onClose,
  onAdd,
  onOpen,
  onToast,
  cartCount,
  cartTotal,
  onOpenCart,
}: {
  product: Product;
  lang: Language;
  t: typeof copy.ua;
  currency: Currency;
  eurRate: number;
  allProducts: Product[];
  onClose: () => void;
  onAdd: (p: Product, size: string) => void;
  onOpen: (p: Product) => void;
  onToast: (text: string) => void;
  cartCount: number;
  cartTotal: string;
  onOpenCart: () => void;
}) {
  const [added, setAdded] = useState(false);
  const productLink = () => {
    const url = new URL(window.location.href);
    url.search = "";
    url.hash = "";
    url.searchParams.set("product", product.id);
    return url.toString();
  };
  const copyLink = async (link: string) => {
    try {
      await navigator.clipboard.writeText(link);
    } catch {
      const area = document.createElement("textarea");
      area.value = link;
      area.style.position = "fixed";
      area.style.opacity = "0";
      document.body.appendChild(area);
      area.select();
      document.execCommand("copy");
      area.remove();
    }
    onToast(t.linkCopied);
  };
  const shareProduct = async () => {
    const link = productLink();
    const title = `${product.brand} ${productName(product, lang)}`;
    const isTouch = window.matchMedia("(pointer: coarse)").matches;
    if (isTouch && typeof navigator.share === "function") {
      try {
        await navigator.share({
          title,
          text: `${title} — ${money(price, currency, eurRate)}`,
          url: link,
        });
      } catch {
        // Closing the share sheet is not an error.
      }
      return;
    }
    await copyLink(link);
  };
  const askLink = () =>
    `https://t.me/Vitaliiivanovich?text=${encodeURIComponent(
      `${t.askVitaliiText}: ${product.brand} ${productName(product, lang)}\n${productLink()}`,
    )}`;
  const related = relatedProducts(product, allProducts);
  const [size, setSize] = useState(product.sizes[0]?.label || "1 шт.");
  const [photo, setPhoto] = useState(0);
  const price =
    product.sizes.find((v) => v.label === size)?.price || product.price;
  const unavailable = product.status === "waiting";
  const gallery = product.images.length ? product.images : [product.image];
  const name = productName(product, lang);
  const fullDescription =
    product.fullDescription[lang] || product.description[lang];
  useEffect(() => {
    const key = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", key);
    document.body.classList.add("modal-open");
    return () => {
      document.removeEventListener("keydown", key);
      document.body.classList.remove("modal-open");
    };
  }, [onClose]);
  return (
    <div className="product-modal-layer" onMouseDown={onClose}>
      <section
        className="product-modal"
        role="dialog"
        aria-modal="true"
        aria-label={name}
        onMouseDown={(e) => e.stopPropagation()}
      >
        <button className="modal-close" onClick={onClose}>
          ×
        </button>
        <div className="modal-media">
          <img
            src={gallery[photo]}
            alt={`${product.brand} ${name}, фото ${photo + 1}`}
          />
          <span className={`status ${product.status}`}>
            {t[product.status]}
          </span>
          {gallery.length > 1 && (
            <div className="modal-gallery">
              {gallery.map((src, index) => (
                <button
                  key={src}
                  className={index === photo ? "active" : ""}
                  type="button"
                  onClick={() => setPhoto(index)}
                  aria-label={`Фото ${index + 1}`}
                >
                  <img src={src} alt="" />
                </button>
              ))}
            </div>
          )}
        </div>
        <div className="modal-copy">
          <p className="brand-label">{product.brand}</p>
          <h2>{name}</h2>
          <p className="modal-kicker">{t.fullDescription}</p>
          <ProductDescription text={fullDescription} />
          <div className="modal-sizes">
            <span>{t.size}</span>
            <div>
              {product.sizes.map((v) => (
                <button
                  key={v.label}
                  className={size === v.label ? "active" : ""}
                  onClick={() => setSize(v.label)}
                >
                  {v.label} · {money(v.price, currency, eurRate)}
                </button>
              ))}
            </div>
          </div>
          <strong className="modal-price">
            {money(price, currency, eurRate)}
          </strong>
          <UnitPrice
            product={product}
            size={size}
            t={t}
            currency={currency}
            eurRate={eurRate}
          />
          <div className="modal-buy">
            <button
              className="modal-add"
              disabled={unavailable}
              onClick={() => {
                onAdd(product, size);
                setAdded(true);
              }}
            >
              {unavailable ? t.waiting : added ? `+ ${t.addOneMore}` : `+ ${t.add}`}
            </button>
            {added && cartCount > 0 && (
              <button type="button" className="modal-go-cart" onClick={onOpenCart}>
                <span>
                  ✓ {t.inCartShort} {cartCount} · {cartTotal}
                </span>
                <strong>{t.checkoutShort} →</strong>
              </button>
            )}
          </div>
          <div className="modal-share">
            <button type="button" className="modal-share-btn" onClick={shareProduct}>
              <span aria-hidden="true">↗︎</span> {t.shareProduct}
            </button>
            <a
              className="modal-ask-btn"
              href={askLink()}
              target="_blank"
              rel="noopener noreferrer"
            >
              <span aria-hidden="true">✈︎</span> {t.askVitalii}
            </a>
          </div>
          {related.length > 0 && (
            <div className="modal-together">
              <h3>{t.boughtTogether}</h3>
              <ul>
                {related.map((item) => (
                  <li key={item.id}>
                    <img src={item.image} alt="" />
                    <span>
                      <strong>
                        <a
                          href="#"
                          onClick={(e) => {
                            e.preventDefault();
                            onOpen(item);
                          }}
                        >
                          {productName(item, lang)}
                        </a>
                      </strong>
                      <small>
                        {item.sizes[0]?.label} · {money(item.sizes[0]?.price || item.price, currency, eurRate)}
                      </small>
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        onAdd(item, item.sizes[0]?.label || "1 шт.");
                        setAdded(true);
                      }}
                    >
                      {t.addShort}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}

function ProductDescription({ text }: { text: string }) {
  const lines = text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  return (
    <div className="modal-description">
      {lines.map((line, index) => {
        const isBullet = /^[•*-]\s+/.test(line);
        const cleanLine = isBullet ? line.replace(/^[•*-]\s+/, "") : line;
        const isHeading =
          !isBullet &&
          (line.endsWith(":") ||
            /^(переваги|спосіб застосування|застереження|преимущества|способ применения|предостережение)$/i.test(
              line.replace(/:$/, ""),
            ));

        if (isHeading) {
          return <h3 key={`${index}-${line}`}>{line}</h3>;
        }
        if (isBullet) {
          return (
            <p className="description-bullet" key={`${index}-${line}`}>
              {cleanLine}
            </p>
          );
        }
        return <p key={`${index}-${line}`}>{line}</p>;
      })}
    </div>
  );
}

function CheckoutForm({
  lang,
  t,
  items,
  total,
  currency,
  eurRate,
  initialResume,
  onBack,
  onSuccess,
}: {
  lang: Language;
  t: typeof copy.ua;
  items: OrderItem[];
  total: number;
  currency: Currency;
  eurRate: number;
  initialResume: TelegramResume | null;
  onBack: () => void;
  onSuccess: (method: ContactMethod) => void;
}) {
  const phoneCodes = [
    { code: "+48", label: "PL +48" },
    { code: "+43", label: "AT +43" },
    { code: "+33", label: "FR +33" },
    { code: "+380", label: "UA +380" },
    { code: "+49", label: "DE +49" },
    { code: "+420", label: "CZ +420" },
    { code: "+421", label: "SK +421" },
    { code: "+44", label: "UK +44" },
    { code: "+353", label: "IE +353" },
    { code: "+39", label: "IT +39" },
    { code: "+34", label: "ES +34" },
    { code: "+31", label: "NL +31" },
    { code: "+32", label: "BE +32" },
    { code: "+370", label: "LT +370" },
    { code: "+371", label: "LV +371" },
    { code: "+372", label: "EE +372" },
    { code: "+355", label: "AL +355" },
    { code: "+376", label: "AD +376" },
    { code: "+374", label: "AM +374" },
    { code: "+994", label: "AZ +994" },
    { code: "+375", label: "BY +375" },
    { code: "+387", label: "BA +387" },
    { code: "+359", label: "BG +359" },
    { code: "+385", label: "HR +385" },
    { code: "+357", label: "CY +357" },
    { code: "+45", label: "DK +45" },
    { code: "+298", label: "FO +298" },
    { code: "+358", label: "FI +358" },
    { code: "+995", label: "GE +995" },
    { code: "+30", label: "GR +30" },
    { code: "+354", label: "IS +354" },
    { code: "+383", label: "XK +383" },
    { code: "+423", label: "LI +423" },
    { code: "+352", label: "LU +352" },
    { code: "+356", label: "MT +356" },
    { code: "+373", label: "MD +373" },
    { code: "+377", label: "MC +377" },
    { code: "+382", label: "ME +382" },
    { code: "+389", label: "MK +389" },
    { code: "+47", label: "NO +47" },
    { code: "+351", label: "PT +351" },
    { code: "+40", label: "RO +40" },
    { code: "+378", label: "SM +378" },
    { code: "+381", label: "RS +381" },
    { code: "+386", label: "SI +386" },
    { code: "+46", label: "SE +46" },
    { code: "+41", label: "CH +41" },
    { code: "+90", label: "TR +90" },
    { code: "+1", label: "US/CA +1" },
  ];
  const [phoneCode, setPhoneCode] = useState("+48");
  const [contactMethod, setContactMethod] = useState<ContactMethod>("telegram");
  const [invoice, setInvoice] = useState(false);
  const [form, setForm] = useState({
    name: "",
    phone: "",
    telegramUsername: "",
    invoiceDetails: "",
    comment: "",
    delivery: "post",
    country: "Polska",
    city: "",
    destination: "",
    website: "",
  });
  const [submitting, setSubmitting] = useState(false);
  const [draftHydrated, setDraftHydrated] = useState(false);
  const [error, setError] = useState("");
  const [verification, setVerification] = useState<{
    flowToken: string;
    browserSecret: string;
    deepLink: string;
    status: "pending" | "verified" | "expired";
    username?: string | null;
    displayName?: string | null;
    phone?: string | null;
    resumeToken?: string;
  } | null>(null);
  const [startingVerification, setStartingVerification] = useState(false);
  const update = (key: keyof typeof form, value: string) =>
    setForm((current) => ({ ...current, [key]: value }));
  const formatPhone = (value: string) =>
    value
      .replace(/\D/g, "")
      .slice(0, 12)
      .replace(/(\d{3})(?=\d)/g, "$1 ");

  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(CHECKOUT_DRAFT_KEY) || "null") as CheckoutDraft | null;
      if (saved) {
        setForm((current) => ({
          ...current,
          name: saved.name || "",
          phone: saved.phone || "",
          telegramUsername: saved.telegramUsername || "",
          invoiceDetails: saved.invoiceDetails || "",
          comment: saved.comment || "",
          delivery: saved.delivery || "post",
          country: saved.country || "Polska",
          city: saved.city || "",
          destination: saved.destination || "",
        }));
        if (saved.phoneCode) setPhoneCode(saved.phoneCode);
        if (saved.contactMethod && CONTACT_METHODS.includes(saved.contactMethod))
          setContactMethod(saved.contactMethod);
        if (saved.invoice) setInvoice(true);
      }
    } catch {
      localStorage.removeItem(CHECKOUT_DRAFT_KEY);
    }
    setDraftHydrated(true);
  }, []);

  useEffect(() => {
    if (!initialResume) return;
    const draft = initialResume.draft || {};
    setForm((current) => ({
      ...current,
      name: draft.name || current.name,
      phone: draft.phone || current.phone,
      delivery: draft.delivery || current.delivery,
      country: draft.country || current.country,
      city: draft.city || current.city,
      destination: draft.destination || current.destination,
    }));
    if (draft.phoneCode) setPhoneCode(draft.phoneCode);
    setVerification({
      flowToken: initialResume.flowToken,
      browserSecret: "",
      resumeToken: initialResume.resumeToken,
      deepLink: "",
      status: "verified",
      username: initialResume.username,
      displayName: initialResume.displayName,
      phone: initialResume.phone,
    });
  }, [initialResume]);

  useEffect(() => {
    if (!draftHydrated) return;
    localStorage.setItem(
      CHECKOUT_DRAFT_KEY,
      JSON.stringify({ ...form, phoneCode, contactMethod, invoice }),
    );
  }, [form, phoneCode, contactMethod, invoice, draftHydrated]);

  useEffect(() => {
    if (!verification || verification.status !== "pending") return;
    let cancelled = false;
    const check = async () => {
      try {
        const response = await fetch(
          `/api/telegram-verification?flow=${encodeURIComponent(verification.flowToken)}`,
          { headers: { "x-verification-secret": verification.browserSecret } },
        );
        if (!response.ok || cancelled) return;
        const result = await response.json() as {
          status: "pending" | "verified" | "expired";
          username?: string | null;
          displayName?: string | null;
          phone?: string | null;
        };
        if (result.status !== "pending") {
          setVerification((current) => current ? { ...current, ...result } : current);
        }
      } catch {}
    };
    void check();
    const timer = window.setInterval(check, 2000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [verification?.flowToken, verification?.browserSecret, verification?.status]);

  const startTelegramVerification = async () => {
    setError("");
    if (verification?.status === "pending" && verification.deepLink) {
      const url = new URL(verification.deepLink);
      window.location.href = `tg://resolve?domain=${url.pathname.slice(1)}&start=${url.searchParams.get("start") || ""}`;
      return;
    }
    setStartingVerification(true);
    try {
      const response = await fetch("/api/telegram-verification", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          language: lang,
          draft: {
            ...form,
            phoneCode,
            items: items.map(({ productId, size, qty }) => ({ productId, size, qty })),
          },
        }),
      });
      if (!response.ok) throw new Error("verification");
      const result = await response.json() as {
        flowToken: string;
        browserSecret: string;
        deepLink: string;
      };
      setVerification({
        flowToken: result.flowToken,
        browserSecret: result.browserSecret,
        deepLink: result.deepLink,
        status: "pending",
      });
      const url = new URL(result.deepLink);
      window.location.href = `tg://resolve?domain=${url.pathname.slice(1)}&start=${url.searchParams.get("start") || ""}`;
    } catch {
      setError(t.orderError);
    } finally {
      setStartingVerification(false);
    }
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    const telegramUsername = form.telegramUsername
      .trim()
      .replace(/^https?:\/\/(?:www\.)?t\.me\//i, "")
      .replace(/^t\.me\//i, "")
      .replace(/^@/, "")
      .split(/[/?#]/)[0];
    if (
      !form.name.trim() ||
      form.phone.replace(/\D/g, "").length < 6 ||
      (!SIMPLE_CHECKOUT && (!form.country.trim() || !form.city.trim() || !form.destination.trim()))
    ) {
      setError(t.required);
      return;
    }
    if (
      SIMPLE_CHECKOUT &&
      contactMethod === "telegram" &&
      !/^[A-Za-z0-9_]{5,32}$/.test(telegramUsername)
    ) {
      setError(t.telegramUsernameInvalid);
      return;
    }
    if (SIMPLE_CHECKOUT && invoice && form.invoiceDetails.trim().length < 3) {
      setError(t.invoiceRequired);
      return;
    }
    if (!SIMPLE_CHECKOUT && (!verification || verification.status !== "verified")) {
      setError(t.telegramRequired);
      return;
    }
    setSubmitting(true);
    try {
      const response = await fetch("/api/order", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...form,
          checkoutMode: SIMPLE_CHECKOUT ? "simple" : "verified",
          contactMethod,
          invoice,
          telegramUsername: contactMethod === "telegram" ? telegramUsername : "",
          phone: `${phoneCode} ${form.phone}`.trim(),
          language: lang,
          displayCurrency: currency,
          eurRate,
          items,
          telegramVerification: verification ? {
            flowToken: verification.flowToken,
            browserSecret: verification.browserSecret,
            resumeToken: verification.resumeToken,
          } : undefined,
        }),
      });
      if (!response.ok) {
        const result = await response.json().catch(() => ({})) as { error?: string };
        if (["unavailable_product", "invalid_variant"].includes(result.error || "")) {
          throw new Error("product");
        }
        if (result.error === "telegram_verification_required") throw new Error("verification");
        if (result.error === "order_service_unavailable") throw new Error("setup");
        throw new Error("order");
      }
      localStorage.removeItem(CHECKOUT_DRAFT_KEY);
      onSuccess(contactMethod);
      if (SIMPLE_CHECKOUT && contactMethod === "telegram") {
        const message = lang === "ru"
          ? "Здравствуйте! Я оформил заказ на сайте CleanTapi Shop."
          : "Добрий день! Я оформив замовлення на сайті CleanTapi Shop.";
        window.location.href = `https://t.me/Vitaliiivanovich?text=${encodeURIComponent(message)}`;
      }
    } catch (error) {
      const code = error instanceof Error ? error.message : "order";
      setError(code === "product" ? t.orderProductError : code === "verification" ? t.telegramRequired : code === "setup" ? t.orderSetupError : t.orderError);
    } finally {
      setSubmitting(false);
    }
  };
  return (
    <form className="checkout-form" onSubmit={submit}>
      <div className="checkout-total">
        <span>{t.total}</span>
        <strong>{money(total, currency, eurRate)}</strong>
      </div>
      <label>
        {t.name}
        <input
          value={form.name}
          onChange={(e) => update("name", e.target.value)}
          autoComplete="name"
          maxLength={100}
          required
        />
      </label>
      <label>
        {t.phone}
        <div className="phone-input">
          <select
            aria-label={t.country}
            value={phoneCode}
            onChange={(e) => setPhoneCode(e.target.value)}
          >
            {phoneCodes.map((item) => (
              <option key={item.code} value={item.code}>
                {item.label}
              </option>
            ))}
          </select>
          <input
            type="tel"
            inputMode="numeric"
            value={form.phone}
            onChange={(e) => update("phone", formatPhone(e.target.value))}
            autoComplete="tel-national"
            placeholder="501 234 567"
            maxLength={15}
            required
          />
        </div>
      </label>
      {SIMPLE_CHECKOUT && (
        <fieldset className="contact-methods">
          <legend>{t.contactMethod}</legend>
          <div>
            {CONTACT_METHODS.map((method) => (
              <button
                key={method}
                type="button"
                className={contactMethod === method ? "active" : ""}
                aria-pressed={contactMethod === method}
                onClick={() => setContactMethod(method)}
              >
                {method === "telegram"
                  ? "Telegram"
                  : method === "whatsapp"
                    ? "WhatsApp"
                    : method === "viber"
                      ? "Viber"
                      : t.contactPhoneCall}
              </button>
            ))}
          </div>
        </fieldset>
      )}
      {(!SIMPLE_CHECKOUT || contactMethod === "telegram") && (
        <label>
          {t.telegramUsername}
          <input
            value={form.telegramUsername}
            onChange={(e) => update("telegramUsername", e.target.value)}
            inputMode="text"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            placeholder={t.telegramUsernamePlaceholder}
            maxLength={64}
            required
          />
          <small className="field-hint">{t.telegramUsernameHint}</small>
        </label>
      )}
      {SIMPLE_CHECKOUT && contactMethod !== "telegram" && (
        <small className="field-hint contact-hint">{t.contactHintOther}</small>
      )}
      {SIMPLE_CHECKOUT && (
        <>
          <label>
            {t.deliveryCountry}
            <select
              value={form.country}
              onChange={(e) => update("country", e.target.value)}
            >
              {DELIVERY_COUNTRIES.map((country) => (
                <option key={country} value={country}>
                  {country}
                </option>
              ))}
              <option value="other">{t.otherCountry}</option>
            </select>
            <small className="field-hint">{t.deliveryNote}</small>
          </label>
          <label className="checkbox-field">
            <input
              type="checkbox"
              checked={invoice}
              onChange={(e) => setInvoice(e.target.checked)}
            />
            <span>{t.invoice}</span>
          </label>
          {invoice && (
            <label>
              {t.invoiceDetails}
              <input
                value={form.invoiceDetails}
                onChange={(e) => update("invoiceDetails", e.target.value)}
                placeholder={t.invoiceDetailsPlaceholder}
                maxLength={200}
                required
              />
            </label>
          )}
          <label>
            {t.comment}
            <textarea
              value={form.comment}
              onChange={(e) => update("comment", e.target.value)}
              placeholder={t.commentPlaceholder}
              maxLength={500}
              rows={3}
            />
          </label>
        </>
      )}
      {/* Temporarily hidden. Set SIMPLE_CHECKOUT to false to restore verified Telegram. */}
      {!SIMPLE_CHECKOUT && <section className={`telegram-verification ${verification?.status === "verified" ? "is-verified" : ""}`}>
        <div className="telegram-verification-copy">
          <span className="telegram-logo">✈</span>
          <div>
            <strong>{t.telegramVerifyTitle}</strong>
            <p>{t.telegramVerifyText}</p>
            <ol className="telegram-verification-steps">
              <li>{t.telegramVerifyStepStart}</li>
              <li>{t.telegramVerifyStepPhone}</li>
              <li>{t.telegramVerifyStepReturn}</li>
            </ol>
          </div>
        </div>
        {verification?.status === "verified" ? (
          <div className="telegram-verified-card">
            <span>✓</span>
            <div>
              <strong>{t.telegramVerified}</strong>
              <small>
                {verification.username ? `@${verification.username}` : verification.displayName}
                {verification.phone ? ` · ${verification.phone}` : ""}
              </small>
            </div>
          </div>
        ) : (
          <>
            <button
              className="telegram-verify-button"
              type="button"
              onClick={startTelegramVerification}
              disabled={startingVerification}
            >
              {startingVerification
                ? t.telegramOpening
                : verification?.status === "pending"
                  ? t.telegramReopen
                  : verification?.status === "expired"
                    ? t.telegramRestart
                    : t.telegramVerifyButton}
            </button>
            {verification?.status === "pending" && (
              <p className="telegram-pending"><span />{t.telegramWaiting}</p>
            )}
          </>
        )}
      </section>}
      {/* Temporarily hidden. Set SIMPLE_CHECKOUT to false to restore delivery fields. */}
      {!SIMPLE_CHECKOUT && <>
      <label>
        {t.delivery}
        <select
          value={form.delivery}
          onChange={(e) => update("delivery", e.target.value)}
        >
          <option value="post">{t.post}</option>
          <option value="courier">{t.courier}</option>
          <option value="pickup">{t.pickup}</option>
          <option value="agree">{t.agreeDelivery}</option>
        </select>
      </label>
      <div className="checkout-grid">
        <label>
          {t.country}
          <input
            value={form.country}
            onChange={(e) => update("country", e.target.value)}
            autoComplete="country-name"
            maxLength={80}
            required
          />
        </label>
        <label>
          {t.city}
          <input
            value={form.city}
            onChange={(e) => update("city", e.target.value)}
            autoComplete="address-level2"
            maxLength={100}
            required
          />
        </label>
      </div>
      <label>
        {t.destination}
        <input
          value={form.destination}
          onChange={(e) => update("destination", e.target.value)}
          autoComplete="street-address"
          maxLength={160}
          required
        />
      </label>
      </>}
      <label className="website-field" aria-hidden="true">
        Website
        <input
          tabIndex={-1}
          autoComplete="off"
          value={form.website}
          onChange={(e) => update("website", e.target.value)}
        />
      </label>
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      <button
        className="submit-order"
        type="submit"
        disabled={submitting || (!SIMPLE_CHECKOUT && verification?.status !== "verified")}
      >
        {submitting ? t.sending : `${t.sendOrder} →`}
      </button>
      <button className="back-cart" type="button" onClick={onBack}>
        ← {t.backToCart}
      </button>
    </form>
  );
}
