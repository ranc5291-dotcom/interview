// Normalizes markdown, Big-O notation, tech terms, and acronyms so browser TTS
// pronounces them naturally and clearly instead of mangling spelling.

const PHONETIC_REPLACEMENTS: [RegExp, string][] = [
  // Brand & common tech names
  [/\bVeyrivo\b/gi, 'Veh-ree-voh'],
  [/\bPostgreSQL\b/gi, 'Postgres Q L'],
  [/\bPostgres\b/gi, 'Postgres'],
  [/\bMySQL\b/gi, 'My sequel'],
  [/\bSQLite\b/gi, 'sequel lite'],
  [/\bNoSQL\b/gi, 'no sequel'],
  [/\bGraphQL\b/gi, 'Graph Q L'],
  [/\bSQL\b/g, 'S Q L'],
  [/\bgRPC\b/g, 'G R P C'],
  [/\bNode\.js\b/gi, 'Node J S'],
  [/\bNext\.js\b/gi, 'Next J S'],
  [/\bReact\.js\b/gi, 'React J S'],
  [/\bVue\.js\b/gi, 'View J S'],
  [/\bExpress\.js\b/gi, 'Express J S'],
  [/\bFastAPI\b/gi, 'Fast A P I'],
  [/\bPyTorch\b/gi, 'Pie Torch'],
  [/\bKubernetes\b/gi, 'Coo-ber-net-ees'],
  [/\bk8s\b/gi, 'Kubernetes'],
  [/\bNginx\b/gi, 'Engine X'],
  [/\bRedis\b/gi, 'Red-iss'],
  [/\bKafka\b/gi, 'Kaff-ka'],
  [/\bLinux\b/gi, 'Linn-ucks'],
  [/\bJSON\b/g, 'jay-sawn'],
  [/\bYAML\b/g, 'yammel'],
  [/\bUUIDs\b/g, 'U U I Ds'],
  [/\bUUID\b/g, 'U U I D'],
  [/\bCI\/CD\b/g, 'C I, C D'],
  [/\bUI\/UX\b/g, 'U I, U X'],
  [/\bI\/O\b/g, 'I O'],
  [/\bC\+\+/g, 'C plus plus'],
  [/\bC#/g, 'C sharp'],
  [/\b\.NET\b/gi, 'dot net'],
  [/\buseEffect\b/g, 'use Effect'],
  [/\buseState\b/g, 'use State'],
  [/\buseMemo\b/g, 'use Memo'],
  [/\buseCallback\b/g, 'use Callback'],
  [/\buseDebounce\b/g, 'use Debounce'],
  [/\bAsyncIO\b/gi, 'async I O'],
  [/\blibuv\b/gi, 'lib U V'],
  [/\bBase62\b/gi, 'Base sixty two'],
  [/\bmalloc\b/g, 'mal-ock'],
  [/\bDENSE_RANK\b/g, 'dense rank'],
  [/\bROW_NUMBER\b/g, 'row number'],
  [/\bGROUP BY\b/g, 'group by'],
  [/\bSTAR method\b/gi, 'star method'],

  // Big-O complexity notation
  [/\bO\(\s*n\s*\^\s*2\s*\)/gi, 'O of n squared'],
  [/\bO\(\s*n²\s*\)/gi, 'O of n squared'],
  [/\bO\(\s*n\s*log\s*n\s*\)/gi, 'O of n log n'],
  [/\bO\(\s*log\s*n\s*\)/gi, 'O of log n'],
  [/\bO\(\s*V\s*\+\s*E\s*\)/gi, 'O of V plus E'],
  [/\bO\(\s*n\s*\+\s*m\s*\)/gi, 'O of n plus m'],
  [/\bO\(\s*1\s*\)/g, 'O of 1'],
  [/\bO\(\s*n\s*\)/gi, 'O of n'],
  [/\bBig-O\b/gi, 'Big O'],
  [/\b62\^7\b/g, '62 to the power of 7'],
  [/\b10:1\b/g, '10 to 1'],

  // Acronyms that TTS often misreads as gibberish words
  [/\bAPIs\b/g, 'A P I s'],
  [/\bAPI\b/g, 'A P I'],
  [/\bURLs\b/g, 'U R L s'],
  [/\bURL\b/g, 'U R L'],
  [/\bURI\b/g, 'U R I'],
  [/\bHTTPS\b/g, 'H T T P S'],
  [/\bHTTP\b/g, 'H T T P'],
  [/\bHTML\b/g, 'H T M L'],
  [/\bCSS\b/g, 'C S S'],
  [/\bJWT\b/g, 'J W T'],
  [/\bDSA\b/g, 'D S A'],
  [/\bDBMS\b/g, 'D B M S'],
  [/\bRDBMS\b/g, 'R D B M S'],
  [/\bOOP\b/g, 'O O P'],
  [/\bTPS\b/g, 'T P S'],
  [/\bQPS\b/g, 'Q P S'],
  [/\bRPS\b/g, 'R P S'],
  [/\bSLA\b/g, 'S L A'],
  [/\bSPOFs\b/g, 'single points of failure'],
  [/\bSPOF\b/g, 'single point of failure'],
  [/\bLRU\b/g, 'L R U'],
  [/\bTTL\b/g, 'T T L'],
  [/\bCDN\b/g, 'C D N'],
  [/\bDNS\b/g, 'D N S'],
  [/\bORM\b/g, 'O R M'],
  [/\bMVC\b/g, 'M V C'],
  [/\bAWS\b/g, 'A W S'],
  [/\bGCP\b/g, 'G C P'],
  [/\bCLI\b/g, 'C L I'],
  [/\bSDK\b/g, 'S D K'],
  [/\bIDE\b/g, 'I D E'],
  [/\bSSR\b/g, 'S S R'],
  [/\bCSR\b/g, 'C S R'],
  [/\bRSC\b/g, 'R S C'],
  [/\bGIL\b/g, 'G I L'],
  [/\bLLMs\b/g, 'L L M s'],
  [/\bLLM\b/g, 'L L M'],
  [/\bNLP\b/g, 'N L P'],
  [/\bBFS\b/g, 'B F S'],
  [/\bDFS\b/g, 'D F S'],
  [/\bAI\b/g, 'A I'],
  [/\bML\b/g, 'M L'],
  [/\bDBs\b/g, 'databases'],
  [/\bDB\b/g, 'database'],
  [/\bUI\b/g, 'U I'],
  [/\bUX\b/g, 'U X'],
  [/\bFIFO\b/g, 'fie-foh'],
  [/\bLIFO\b/g, 'lie-foh'],
  [/\bACID\b/g, 'acid'],
  [/\bCRUD\b/g, 'crud'],
  [/\bREST\b/g, 'rest'],
  [/\bCORS\b/g, 'cores'],
  [/\bDOM\b/g, 'dom'],
  [/\bRAM\b/g, 'ram'],
  [/\bCPU\b/g, 'C P U'],
  [/\bGPU\b/g, 'G P U'],
  [/\bTCP\b/g, 'T C P'],
  [/\bUDP\b/g, 'U D P'],
  [/\bTLS\b/g, 'T L S'],
  [/\bSSL\b/g, 'S S L'],
  [/\bSSH\b/g, 'S S H'],
];

export function formatTextForSpeech(text: string): string {
  // 1. Strip markdown formatting, code blocks, and URLs
  let spoken = text
    .replace(/```[\s\S]*?```/g, ' I have shared a code snippet in the chat. ')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/\*([^*]+)\*/g, '$1')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/https?:\/\/\S+/g, 'the link in chat')
    .replace(/\be\.g\.\s*/gi, 'for example, ')
    .replace(/\bi\.e\.\s*/gi, 'that is, ')
    .replace(/\bvs\.\s*/gi, 'versus ')
    .replace(/->|→/g, ' leads to ')
    .replace(/—/g, ', ');

  // 2. Apply technical pronunciation rules
  for (const [pattern, replacement] of PHONETIC_REPLACEMENTS) {
    spoken = spoken.replace(pattern, replacement as never);
  }

  return spoken
    .replace(/[_]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function splitTextIntoSpeechChunks(text: string, maxChunkLength = 220): string[] {
  const sentences = text.match(/[^.!?]+[.!?]+|[^.!?]+$/g) || [text];
  const chunks: string[] = [];
  let current = '';

  for (const raw of sentences) {
    const s = raw.trim();
    if (!s) continue;
    if ((current + ' ' + s).trim().length <= maxChunkLength) {
      current = (current + ' ' + s).trim();
    } else {
      if (current) chunks.push(current);
      current = s;
    }
  }
  if (current) chunks.push(current);
  return chunks;
}

export function pickBestEnglishVoice(voices: SpeechSynthesisVoice[]): SpeechSynthesisVoice | undefined {
  if (!voices.length) return undefined;

  const priorityMatchers: ((v: SpeechSynthesisVoice) => boolean)[] = [
    (v) => v.lang === 'en-US' && /Natural|Neural|Aria|Jenny|Guy/i.test(v.name),
    (v) => v.lang.startsWith('en') && /Google US English|Google UK English Female|Samantha|Karen|Daniel/i.test(v.name),
    (v) => v.lang.startsWith('en') && /Natural|Neural|Online|Enhanced|Premium/i.test(v.name),
    (v) => v.lang === 'en-US',
    (v) => v.lang.startsWith('en'),
  ];

  for (const match of priorityMatchers) {
    const found = voices.find(match);
    if (found) return found;
  }

  return voices[0];
}
