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
  privacyBtn: string;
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
  restoreCleanBtn: string;
  exportAuditBtn: string;
  ballotBoxSettingsTitle: string;
}

export const DICTIONARIES: Record<Locale, Dictionary> = {
  en: {
    subtitle: 'Coercion-Resistant Shielded Zcash Governance & Public Audit',
    tabVote: 'Shielded Voting Booth',
    tabAudit: '8-Check Audit & Tamper Lab',
    tabProtocol: 'Protocol & Trust Model',
    privacyBtn: 'Trust Boundaries',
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
    pasteWalletMemoTitle: 'Or Import Decrypted Memo from Zingo / Unstoppable / Zodl',
    pasteWalletMemoPlaceholder:
      'Paste raw ZV1|... memo or wallet JSON export received at the Ballot Box address',
    verifyAndTallyBtn: 'Verify Proof & Record Ballot',
    auditBannerPass: 'ALL 8/8 CRYPTOGRAPHIC AUDIT CHECKS PASSED',
    auditBannerFail: 'TAMPERING OR PROTOCOL VIOLATION DETECTED',
    tamperLabTitle: 'Adversarial Tamper Simulator (Attack the Election)',
    tamperLabDesc:
      'Click any real-world attack below to corrupt the audit bundle — watch the independent 8-check verifier catch it immediately.',
    attackFlip: 'Attack 1: Flip 1 Vote',
    attackDouble: 'Attack 2: Double-Vote',
    attackStuff: 'Attack 3: Stuff Fake Voter',
    attackInflate: 'Attack 4: Inflate Tally (+1)',
    restoreCleanBtn: 'Restore Verified Clean Election',
    exportAuditBtn: 'Download .zecvoice-audit.json',
    ballotBoxSettingsTitle: 'Ballot Box Zcash Unified Address (Testnet / Mainnet)',
  },
  kk: {
    subtitle: 'Қысымсыз қорғалған Zcash дауыс беру және ашық аудит',
    tabVote: 'Жасырын дауыс беру',
    tabAudit: '8-тексерісті аудит және шабуыл зертханасы',
    tabProtocol: 'Хаттама және сенім моделі',
    privacyBtn: 'Сенім шекаралары',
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
    pasteWalletMemoTitle: 'Немесе Zingo / Unstoppable / Zodl әмиянынан memo импорттау',
    pasteWalletMemoPlaceholder: 'ZV1|... memo мәтінін немесе әмиян JSON файлын қойыңыз',
    verifyAndTallyBtn: 'Дәлелді тексеру және тіркеу',
    auditBannerPass: 'БАРЛЫҚ 8/8 КРИПТОГРАФИЯЛЫҚ ТЕКСЕРІС ӨТТІ',
    auditBannerFail: 'БҰРМАЛАУ НЕМЕСЕ ХАТТАМА БҰЗУ АНЫҚТАЛДЫ',
    tamperLabTitle: 'Бұрмалау симуляторы (Сайлауға шабуыл жасап көру)',
    tamperLabDesc:
      'Төмендегі кез келген шабуылды басыңыз — тәуелсіз аудитор бұрмалауды бірден анықтайды.',
    attackFlip: 'Шабуыл 1: 1 дауысты өзгерту',
    attackDouble: 'Шабуыл 2: Қос дауыс салу',
    attackStuff: 'Шабуыл 3: Жалған сайлаушы қосу',
    attackInflate: 'Шабуыл 4: Есепті +1 арттыру',
    restoreCleanBtn: 'Таза нәтижені қалпына келтіру',
    exportAuditBtn: 'Аудит JSON жүктеу',
    ballotBoxSettingsTitle: 'Жәшіктің Zcash Unified мекенжайы (Testnet / Mainnet)',
  },
  ru: {
    subtitle: 'Защищённое от давления голосование на Zcash и открытый аудит',
    tabVote: 'Кабина голосования',
    tabAudit: '8-ступенчатый аудит и атаки',
    tabProtocol: 'Протокол и модель доверия',
    privacyBtn: 'Границы доверия',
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
    pasteWalletMemoTitle: 'Или импортировать Memo из Zingo / Unstoppable / Zodl',
    pasteWalletMemoPlaceholder:
      'Вставьте расшифрованный ZV1|... memo или JSON из кошелька',
    verifyAndTallyBtn: 'Проверить доказательство и учесть голос',
    auditBannerPass: 'ВСЕ 8/8 КРИПТОГРАФИЧЕСКИХ ПРОВЕРОК ПРОЙДЕНЫ',
    auditBannerFail: 'ОБНАРУЖЕНА ПОДДЕЛКА ИЛИ НАРУШЕНИЕ ПРОТОКОЛА',
    tamperLabTitle: 'Симулятор атак на выборы (проверка аудитора)',
    tamperLabDesc:
      'Нажмите любую атаку ниже, чтобы подделать итоги — независимый аудитор мгновенно поймает подмену.',
    attackFlip: 'Атака 1: Подменить 1 голос',
    attackDouble: 'Атака 2: Вбросить двойной голос',
    attackStuff: 'Атака 3: Вбросить чужака',
    attackInflate: 'Атака 4: Накрутить итог (+1)',
    restoreCleanBtn: 'Вернуть честный результат',
    exportAuditBtn: 'Скачать .zecvoice-audit.json',
    ballotBoxSettingsTitle: 'Shielded Unified-адрес урны (Testnet / Mainnet)',
  },
};
