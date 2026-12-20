/**
 * Real Kazakhstan Civic Governance Scenarios & Custom Election Builder.
 */

import {
  createSignedBallotMemo,
  generateVoterCredential,
  type VoterCredential,
} from '../crypto/ballot';
import {
  buildMerkleTree,
  getMerkleProof,
  type MerkleTree,
} from '../crypto/merkle';
import {
  buildBallotBoxTestnetUA,
  buildSampleTestnetUivk,
  type ZcashNetwork,
} from '../zcash/address';
import {
  computeProposalRulesHash,
  type CastBallotRecord,
  type ElectionAuditBundle,
  type ElectionProposal,
} from './audit';

export interface GovernanceTemplate {
  id: string;
  badge: string;
  organization: string;
  title: { en: string; kk: string; ru: string };
  description: { en: string; kk: string; ru: string };
  options: { en: string[]; kk: string[]; ru: string[] };
  rosterCount: number;
  memberPrefix: string;
}

export const KAZAKHSTAN_TEMPLATES: GovernanceTemplate[] = [
  {
    id: 'OSI-ALMATY-42',
    badge: 'ОСИ / HOA Budget',
    organization: 'ОСИ «Алатау-42» (Almaty)',
    title: {
      en: 'Approve 14.5M ₸ Elevator & Roof Renovation Tender',
      kk: '14,5 млн ₸ лифт және шатыр жөндеу тендерін бекіту',
      ru: 'Утверждение тендера на ремонт лифта и крыши (14,5 млн ₸)',
    },
    description: {
      en: 'Coercion-resistant apartment owners vote. Ballots stay encrypted in Zcash shielded memos until closing so neither the ОСИ board nor contractors can pressure residents.',
      kk: 'Пәтер иелерінің қысымсыз жасырын дауыс беруі. Дауыстар аяқталғанға дейін Zcash shielded memo ішінде шифрланады.',
      ru: 'Защищённое от давления голосование собственников квартир. Бюллетени шифруются в shielded memo Zcash до закрытия голосования.',
    },
    options: {
      en: [
        'Contractor A — 14.5M ₸ (24-month warranty, itemized audit)',
        'Contractor B — 12.8M ₸ (12-month warranty)',
        'Reject both bids & demand open re-tender',
      ],
      kk: [
        'Мердігер A — 14,5 млн ₸ (24 ай кепілдік, толық смета)',
        'Мердігер B — 12,8 млн ₸ (12 ай кепілдік)',
        'Екеуін де қабылдамай, ашық қайта тендер өткізу',
      ],
      ru: [
        'Подрядчик A — 14,5 млн ₸ (гарантия 24 мес., открытая смета)',
        'Подрядчик B — 12,8 млн ₸ (гарантия 12 мес.)',
        'Отклонить обе заявки и провести новый открытый тендер',
      ],
    },
    rosterCount: 12,
    memberPrefix: 'Apt',
  },
  {
    id: 'UNI-KZ-INTEGRITY',
    badge: 'University Senate',
    organization: 'Kazakhstan University Student & Faculty Assembly',
    title: {
      en: 'Mandate Double-Blind Exam Grading & Independent Appeals',
      kk: 'Емтихандарды жасырын бағалау және тәуелсіз апелляция енгізу',
      ru: 'Введение слепой проверки экзаменов и независимой апелляции',
    },
    description: {
      en: 'Students and faculty vote without fear of retaliation from department chairs. Eligibility is enforced via a locked Merkle root while every vote stays private on Zcash.',
      kk: 'Студенттер мен оқытушылар қысымнан қорықпай дауыс береді. Қатысу құқығы Merkle түбірімен расталады.',
      ru: 'Студенты и преподаватели голосуют без страха давления со стороны кафедры. Право голоса проверяется через Merkle-корень.',
    },
    options: {
      en: [
        'Approve double-blind grading starting next semester',
        'Pilot in Computer Science & Engineering first',
        'Keep current grading procedure',
      ],
      kk: [
        'Келесі семестрден бастап толық енгізу',
        'Алдымен IT және инженерия факультетінде пилот жасау',
        'Қазіргі жүйені қалдыру',
      ],
      ru: [
        'Ввести слепую проверку со следующего семестра',
        'Запустить пилот на факультете IT и инженерии',
        'Оставить текущую процедуру',
      ],
    },
    rosterCount: 10,
    memberPrefix: 'Student',
  },
  {
    id: 'CIVIC-ASTANA-GRANT',
    badge: 'Civic Budget',
    organization: 'Astana District Participatory Budget (8M ₸)',
    title: {
      en: 'Allocate 8M ₸ Neighborhood Community Improvement Grant',
      kk: '8 млн ₸ аудандық қоғамдық грантты бөлу',
      ru: 'Распределение районного гранта благоустройства (8 млн ₸)',
    },
    description: {
      en: 'Residents choose how neighborhood funds are spent with verifiable 1-person-1-vote nullifiers and a public Viewing-Key audit anyone can check.',
      kk: 'Тұрғындар аудан бюджетін 1-адам-1-дауыс нуллификаторы және ашық Viewing-Key аудиті арқылы бөледі.',
      ru: 'Жители распределяют грант с защитой 1-человек-1-голос (nullifier) и публичным аудитом по Viewing Key.',
    },
    options: {
      en: [
        'Solar street lighting & winter-safe pedestrian paths',
        'Free neighborhood youth robotics & coding lab',
        'Accessible playground & courtyard greenery',
      ],
      kk: [
        'Күн энергиялы жарықтандыру және қауіпсіз жаяу жүргінші жолдары',
        'Жастарға арналған тегін робототехника және кодтау зертханасы',
        'Қолжетімді балалар алаңы және ауланы көгалдандыру',
      ],
      ru: [
        'Солнечное освещение и безопасные зимние тротуары',
        'Бесплатная молодёжная лаборатория робототехники и кода',
        'Доступная детская площадка и озеленение двора',
      ],
    },
    rosterCount: 10,
    memberPrefix: 'Resident',
  },
];

export interface LiveElectionState {
  bundle: ElectionAuditBundle;
  merkleTree: MerkleTree;
  demoVoterCredentials: VoterCredential[];
  votedCommitments: string[];
}

export async function createLiveElectionFromTemplate(params: {
  template: GovernanceTemplate;
  network?: ZcashNetwork;
  ballotBoxAddress?: string;
  viewingKeyReference?: string;
  preCastCount?: number;
}): Promise<LiveElectionState> {
  const network: ZcashNetwork = params.network ?? 'testnet';
  const ballotBoxAddress =
    params.ballotBoxAddress ||
    buildBallotBoxTestnetUA(`ZECVOICE-${params.template.id}`);
  const viewingKeyReference =
    params.viewingKeyReference ??
    (network === 'testnet'
      ? buildSampleTestnetUivk(`ZECVOICE-UIVK-${params.template.id}`)
      : undefined);

  const credentials: VoterCredential[] = [];
  for (let i = 1; i <= params.template.rosterCount; i++) {
    credentials.push(
      await generateVoterCredential(`${params.template.memberPrefix} #${i}`)
    );
  }

  const merkleTree = buildMerkleTree(credentials.map((c) => c.commitment));
  const now = new Date();
  const closes = new Date(now.getTime() + 48 * 3600 * 1000);

  const proposalBase: Omit<ElectionProposal, 'rulesHash'> = {
    id: params.template.id,
    title: params.template.title.en,
    organization: params.template.organization,
    description: params.template.description.en,
    options: params.template.options.en,
    network,
    ballotBoxAddress,
    viewingKeyReference,
    createdAt: now.toISOString(),
    closesAt: closes.toISOString(),
    rosterMerkleRoot: merkleTree.root,
    rosterSize: credentials.length,
  };

  const proposal: ElectionProposal = {
    ...proposalBase,
    rulesHash: computeProposalRulesHash(proposalBase),
  };

  const preCastCount = Math.min(
    params.preCastCount ?? Math.max(0, credentials.length - 3),
    credentials.length
  );

  const sampleChoices = [0, 2, 0, 1, 0, 2, 0, 1, 2, 0, 1, 0];
  const ballots: CastBallotRecord[] = [];
  const tally = proposal.options.map(() => 0);
  const votedCommitments: string[] = [];

  for (let i = 0; i < preCastCount; i++) {
    const voter = credentials[i];
    const optIdx =
      sampleChoices[i % sampleChoices.length] % proposal.options.length;
    const signed = await createSignedBallotMemo({
      proposalId: proposal.id,
      optionIndex: optIdx,
      credential: voter,
    });
    const proof = getMerkleProof(merkleTree, voter.commitment)!;
    ballots.push({
      id: `BAL-${String(i + 1).padStart(3, '0')}`,
      memo: signed.memo,
      castAt: new Date(
        now.getTime() - (preCastCount - i) * 360_000
      ).toISOString(),
      source: 'demo_cryptographic_fixture',
      merkleProof: proof.siblings,
    });
    tally[optIdx] += 1;
    votedCommitments.push(voter.commitment);
  }

  return {
    bundle: {
      schemaVersion: 'zecvoice-audit-v1',
      proposal,
      ballots,
      publishedTally: tally,
    },
    merkleTree,
    demoVoterCredentials: credentials,
    votedCommitments,
  };
}

export async function createCustomElection(params: {
  title: string;
  organization: string;
  description: string;
  options: string[];
  rosterSize: number;
  network: ZcashNetwork;
  ballotBoxAddress: string;
  viewingKeyReference?: string;
}): Promise<LiveElectionState> {
  const cleanSlug = params.organization
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 12);
  const id = `${cleanSlug || 'CUSTOM'}-${Math.floor(1000 + Math.random() * 9000)}`;

  const template: GovernanceTemplate = {
    id,
    badge: 'Custom Election',
    organization: params.organization.trim(),
    title: {
      en: params.title.trim(),
      kk: params.title.trim(),
      ru: params.title.trim(),
    },
    description: {
      en: params.description.trim() || 'Custom coercion-resistant shielded Zcash governance vote.',
      kk: params.description.trim() || 'Custom coercion-resistant shielded Zcash governance vote.',
      ru: params.description.trim() || 'Custom coercion-resistant shielded Zcash governance vote.',
    },
    options: {
      en: params.options,
      kk: params.options,
      ru: params.options,
    },
    rosterCount: Math.max(3, Math.min(32, Math.round(params.rosterSize))),
    memberPrefix: 'Member',
  };

  return createLiveElectionFromTemplate({
    template,
    network: params.network,
    ballotBoxAddress: params.ballotBoxAddress,
    viewingKeyReference: params.viewingKeyReference,
    preCastCount: 0, // Brand-new election starts with 0 cast ballots
  });
}
