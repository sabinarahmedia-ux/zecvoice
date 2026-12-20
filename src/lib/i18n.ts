export type Locale = 'en' | 'kk' | 'ru';

export const LOCALE_LABELS: Record<Locale, string> = {
  kk: 'Қаз',
  en: 'EN',
  ru: 'Рус',
};

export interface Dictionary {
  subtitle: string;
  tabVote: string;
  tabAudit: string;
  tabProtocol: string;
  createElectionBtn: string;
  scenarioLabel: string;
  rosterRootLabel: string;
  eligibleVotersLabel: string;
  castBallotsLabel: string;
  voterStationTitle: string;
  selectCredentialLabel: string;
  chooseOptionLabel: string;
  signAndSealBtn: string;
  zip321BoxTitle: string;
  ingestMemoBtn: string;
  pasteWalletMemoTitle: string;
  pasteWalletMemoPlaceholder: string;
  verifyAndTallyBtn: string;
  auditBannerPass: string;
  auditBannerFail: string;
  tamperLabTitle: string;
  tamperLabDesc: string;
  attackFlip: string;
  attackDouble: string;
  attackStuff: string;
  attackInflate: string;
  attackRules: string;
  restoreCleanBtn: string;
  exportAuditBtn: string;
  ballotBoxSettingsTitle: string;
}

export const DICTIONARIES: Record<Locale, Dictionary> = {
  en: {
    subtitle: 'Coercion-Resistant Shielded Zcash Governance & 10-Check Auditor',
    tabVote: 'Shielded Voting Booth',
    tabAudit: '10-Check Audit & Tamper Lab',
    tabProtocol: 'Protocol & Trust Model',
    createElectionBtn: 'New Election',
    scenarioLabel: 'Kazakhstan Governance Proposal',
    rosterRootLabel: 'Locked Eligible-Voter Merkle Root',
    eligibleVotersLabel: 'Eligible Roster',
    castBallotsLabel: 'Sealed Ballots',
    voterStationTitle: 'Cast a Coercion-Resistant Shielded Ballot',
    selectCredentialLabel:
      'Active Anonymous Voter Credential (private key stays in browser)',
    chooseOptionLabel: 'Select your private choice',
    signAndSealBtn: 'Sign Ballot (ECDSA P-256) & Generate Shielded ZIP-321 QR',
    zip321BoxTitle: 'Encrypted Zcash Shielded Ballot (ZIP-321)',
    ingestMemoBtn: 'Submit Decrypted Shielded Memo to Tally Box',
    pasteWalletMemoTitle:
      'Or Import Decrypted Memo + Optional Testnet/Mainnet TxID from Wallet',
    pasteWalletMemoPlaceholder:
      'Paste raw ZV1|... memo or JSON tx export from Zingo / Unstoppable / Zodl',
    verifyAndTallyBtn: 'Verify Proof & Record Ballot',
    auditBannerPass: 'ALL 10/10 CRYPTOGRAPHIC AUDIT CHECKS PASSED',
    auditBannerFail: 'TAMPERING OR PROTOCOL VIOLATION DETECTED',
    tamperLabTitle: 'Adversarial Tamper Simulator (5 Real-World Attacks)',
    tamperLabDesc:
      'Click any attack below to corrupt the election audit bundle — watch the independent 10-check verifier catch it immediately.',
    attackFlip: 'Attack 1: Flip 1 Vote',
    attackDouble: 'Attack 2: Double-Vote',
    attackStuff: 'Attack 3: Stuff Fake Voter',
    attackInflate: 'Attack 4: Inflate Tally (+1)',
    attackRules: 'Attack 5: Rewrite Rules',
    restoreCleanBtn: 'Restore Verified Clean Election',
    exportAuditBtn: 'Download .zecvoice-audit.json',
    ballotBoxSettingsTitle:
      'Ballot Box Unified Address, ZNS Lookup & Read-Only Viewing Key',
  },
  kk: {
    subtitle: 'Қысымсыз қорғалған Zcash дауыс беру және 10-тексерісті аудит',
    tabVote: 'Жасырын дауыс беру',
    tabAudit: '10-тексерісті аудит және шабуылдар',
    tabProtocol: 'Хаттама және сенім моделі',
    createElectionBtn: 'Жаңа сайлау',
    scenarioLabel: 'Қазақстандық басқару ұсынысы',
    rosterRootLabel: 'Бекітілген сайлаушылар Merkle түбірі',
    eligibleVotersLabel: 'Тізімдегі сайлаушылар',
    castBallotsLabel: 'Бекітілген бюллетеньдер',
    voterStationTitle: 'Қысымсыз қорғалған бюллетень жіберу',
    selectCredentialLabel:
      'Анонимді сайлаушы кілті (жеке кілт браузерден шықпайды)',
    chooseOptionLabel: 'Жасырын таңдауыңызды белгілеңіз',
    signAndSealBtn: 'Бюллетеньге қол қою (ECDSA P-256) және ZIP-321 QR жасау',
    zip321BoxTitle: 'Шифрланған Zcash бюллетені (ZIP-321)',
    ingestMemoBtn: 'Ашылған Shielded Memo-ны санау жәшігіне қосу',
    pasteWalletMemoTitle:
      'Немесе Zingo / Unstoppable / Zodl әмиянынан memo + TxID импорттау',
    pasteWalletMemoPlaceholder: 'ZV1|... memo мәтінін немесе әмиян JSON файлын қойыңыз',
    verifyAndTallyBtn: 'Дәлелді тексеру және тіркеу',
    auditBannerPass: 'БАРЛЫҚ 10/10 КРИПТОГРАФИЯЛЫҚ ТЕКСЕРІС ӨТТІ',
    auditBannerFail: 'БҰРМАЛАУ НЕМЕСЕ ХАТТАМА БҰЗУ АНЫҚТАЛДЫ',
    tamperLabTitle: 'Бұрмалау симуляторы (5 нақты шабуыл)',
    tamperLabDesc:
      'Төмендегі кез келген шабуылды басыңыз — тәуелсіз 10-тексерісті аудитор бұрмалауды бірден анықтайды.',
    attackFlip: 'Шабуыл 1: 1 дауысты өзгерту',
    attackDouble: 'Шабуыл 2: Қос дауыс салу',
    attackStuff: 'Шабуыл 3: Жалған сайлаушы',
    attackInflate: 'Шабуыл 4: Есепті +1 арттыру',
    attackRules: 'Шабуыл 5: Ережені өзгерту',
    restoreCleanBtn: 'Таза нәтижені қалпына келтіру',
    exportAuditBtn: 'Аудит JSON жүктеу',
    ballotBoxSettingsTitle:
      'Жәшіктің Unified мекенжайы, ZNS іздеу және Viewing Key',
  },
  ru: {
    subtitle: 'Защищённое от давления голосование на Zcash и 10-шаговый аудит',
    tabVote: 'Кабина голосования',
    tabAudit: '10-шаговый аудит и атаки',
    tabProtocol: 'Протокол и модель доверия',
    createElectionBtn: 'Новое голосование',
    scenarioLabel: 'Сценарий голосования в Казахстане',
    rosterRootLabel: 'Зафиксированный Merkle-корень избирателей',
    eligibleVotersLabel: 'Избирателей в списке',
    castBallotsLabel: 'Подано бюллетеней',
    voterStationTitle: 'Подать защищённый от давления бюллетень',
    selectCredentialLabel:
      'Анонимный ключ избирателя (приватный ключ не покидает браузер)',
    chooseOptionLabel: 'Выберите вариант ответа',
    signAndSealBtn: 'Подписать бюллетень (ECDSA P-256) и создать ZIP-321 QR',
    zip321BoxTitle: 'Зашифрованный бюллетень Zcash (ZIP-321)',
    ingestMemoBtn: 'Отправить расшифрованное Memo в урну подсчёта',
    pasteWalletMemoTitle:
      'Или импортировать Memo + опциональный TxID из Zingo / Unstoppable / Zodl',
    pasteWalletMemoPlaceholder:
      'Вставьте расшифрованный ZV1|... memo или JSON из кошелька',
    verifyAndTallyBtn: 'Проверить доказательство и учесть голос',
    auditBannerPass: 'ВСЕ 10/10 КРИПТОГРАФИЧЕСКИХ ПРОВЕРОК ПРОЙДЕНЫ',
    auditBannerFail: 'ОБНАРУЖЕНА ПОДДЕЛКА ИЛИ НАРУШЕНИЕ ПРОТОКОЛА',
    tamperLabTitle: 'Симулятор атак на выборы (5 реальных атак)',
    tamperLabDesc:
      'Нажмите любую атаку ниже — независимый 10-шаговый аудитор мгновенно поймает подмену.',
    attackFlip: 'Атака 1: Подменить 1 голос',
    attackDouble: 'Атака 2: Двойной голос',
    attackStuff: 'Атака 3: Вбросить чужака',
    attackInflate: 'Атака 4: Накрутить итог (+1)',
    attackRules: 'Атака 5: Переписать правила',
    restoreCleanBtn: 'Вернуть честный результат',
    exportAuditBtn: 'Скачать .zecvoice-audit.json',
    ballotBoxSettingsTitle:
      'Unified-адрес урны, поиск ZNS и Read-Only Viewing Key',
  },
};
