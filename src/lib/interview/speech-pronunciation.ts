// Normalizes markdown, Big-O notation, tech terms, and acronyms so browser TTS
// pronounces them naturally and clearly instead of mangling spelling.

const PHONETIC_REPLACEMENTS: [RegExp, string][] = [
  // Brand & common tech names (longer names before generic acronyms)
  [/\bVeyrivo\b/gi, 'Vay-ree-voh'],
  [/\bZenNat\b/gi, 'Zen Nat'],
  [/\bPostgreSQL\b/gi, 'Postgres Q L'],
  [/\bPostgres\b/gi, 'Postgres'],
  [/\bMySQL\b/gi, 'My sequel'],
  [/\bSQLite\b/gi, 'sequel lite'],
  [/\bNoSQL\b/gi, 'no sequel'],
  [/\bGraphQL\b/gi, 'Graph Q L'],
  [/\bSQL\b/gi, 'S Q L'],
  [/\bgRPC\b/g, 'G R P C'],
  [/\bNode\.js\b/gi, 'Node J S'],
  [/\bNext\.js\b/gi, 'Next J S'],
  [/\bReact\.js\b/gi, 'React J S'],
  [/\bVue\.js\b/gi, 'View J S'],
  [/\bExpress\.js\b/gi, 'Express J S'],
  [/\bFastAPI\b/gi, 'Fast A P I'],
  [/\bPyTorch\b/gi, 'Pie-torch'],
  [/\bKubernetes\b/gi, 'Koo-ber-net-eez'],
  [/\bk8s\b/gi, 'Kubernetes'],
  [/\bNginx\b/gi, 'Engine X'],
  [/\bRedis\b/gi, 'Red-iss'],
  [/\bKafka\b/gi, 'Kahf-kah'],
  [/\bLinux\b/gi, 'Lih-nuks'],
  [/\bJSON\b/g, 'jay-son'],
  [/\bYAML\b/g, 'yam-ul'],
  [/\bOAuth\s*2(?:\.0)?\b/gi, 'Oh-auth two'],
  [/\bOAuth\b/gi, 'Oh-auth'],
  [/\bDevOps\b/gi, 'Dev-ops'],
  [/\bMLOps\b/gi, 'M L-ops'],
  [/\bUUIDs\b/g, 'U U I Ds'],
  [/\bUUID\b/g, 'U U I D'],
  [/\bCI\/CD\b/gi, 'C I, C D'],
  [/\bUI\/UX\b/gi, 'U I, U X'],
  [/\bI\/O\b/gi, 'I O'],
  [/\bC\+\+/g, 'C plus plus'],
  [/\bC#/g, 'C sharp'],
  [/\b\.NET\b/gi, 'dot net'],
  [/\buseEffect\b/g, 'use effect'],
  [/\buseState\b/g, 'use state'],
  [/\buseMemo\b/g, 'use memo'],
  [/\buseCallback\b/g, 'use callback'],
  [/\buseDebounce\b/g, 'use debounce'],
  [/\bAsyncIO\b/gi, 'async I O'],
  [/\blibuv\b/gi, 'lib U V'],
  [/\bBase62\b/gi, 'Base sixty-two'],
  [/\bmalloc\b/g, 'mal-ock'],
  [/\bDENSE_RANK\b/g, 'dense rank'],
  [/\bROW_NUMBER\b/g, 'row number'],
  [/\bGROUP BY\b/g, 'group by'],
  [/\bSTAR method\b/gi, 'star method'],

  // Numbers with units that TTS otherwise reads as letters ("10k" -> "10 kay")
  [/\b(\d+(?:\.\d+)?)\s*ms\b/gi, '$1 milliseconds'],
  [/\b(\d+(?:\.\d+)?)k\b/g, '$1 thousand'],
  [/\b(\d+(?:\.\d+)?)M\b/g, '$1 million'],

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
  [/\bHTTP\/2\b/g, 'H T T P 2'],
  [/\bHTTP\/3\b/g, 'H T T P 3'],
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
  [/\bGPT\b/g, 'G P T'],
  [/\bNLP\b/g, 'N L P'],
  [/\bBERT\b/g, 'Bert'],
  [/\bCNN\b/g, 'C N N'],
  [/\bRNN\b/g, 'R N N'],
  [/\bBFS\b/g, 'B F S'],
  [/\bDFS\b/g, 'D F S'],
  [/\bAI\b/g, 'A I'],
  [/\bML\b/g, 'M L'],
  [/\bRAG\b/g, 'rag'],
  [/\bDBs\b/g, 'databases'],
  [/\bDB\b/g, 'database'],
  [/\bUI\b/g, 'U I'],
  [/\bUX\b/g, 'U X'],
  [/\bSSO\b/g, 'S S O'],
  [/\bSAML\b/g, 'sammel'],
  [/\bRBAC\b/g, 'R B A C'],
  [/\bABAC\b/g, 'A B A C'],
  [/\bETL\b/g, 'E T L'],
  [/\bELT\b/g, 'E L T'],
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
    .replace(/^\s*[-*•]\s+/gm, '')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/https?:\/\/\S+/g, 'the link in chat')
    .replace(/\be\.g\.\s*/gi, 'for example, ')
    .replace(/\bi\.e\.\s*/gi, 'that is, ')
    .replace(/\betc\./gi, 'et cetera')
    .replace(/\bapprox\.\s*/gi, 'approximately ')
    .replace(/\bvs\.\s*/gi, 'versus ')
    .replace(/=>/g, ' arrow ')
    .replace(/->|→/g, ' leads to ')
    .replace(/[—–]/g, ', ')
    .replace(/\s&\s/g, ' and ');

  // 2. Apply technical pronunciation rules
  for (const [pattern, replacement] of PHONETIC_REPLACEMENTS) {
    spoken = spoken.replace(pattern, replacement as never);
  }

  return spoken
    .replace(/[_]/g, ' ')
    .replace(/[^\S\n]+/g, ' ')
    .replace(/\n{2,}/g, '\n')
    .replace(/[ \t]+([,.!?;:])/g, '$1')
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

/**
 * Ranks installed browser voices so the most natural, accurate English voice
 * wins. Neural/online voices (Edge "Aria/Jenny Online (Natural)", Chrome
 * "Google US English", macOS "Samantha") are strongly preferred over older
 * robotic SAPI desktop voices.
 */
export function pickBestEnglishVoice(voices: SpeechSynthesisVoice[]): SpeechSynthesisVoice | undefined {
  if (!voices.length) return undefined;

  let best: SpeechSynthesisVoice | undefined;
  let bestScore = -Infinity;

  for (const v of voices) {
    const name = v.name || '';
    let score = 0;

    if (/^en-US/i.test(v.lang)) score += 24;
    else if (/^en[-_]/i.test(v.lang)) score += 14;
    else continue;

    if (/Natural|Neural/i.test(name)) score += 45;
    if (/Online/i.test(name)) score += 12;
    if (/Premium|Enhanced/i.test(name)) score += 10;
    if (
      /Aria|Jenny|Ava|Emma|Michelle|Sonia|Libby|Natasha|Neerja|Samantha|Allison|Susan|Zoe|Karen|Moira|Tessa|Fiona|Serena|Google US English|Google UK English Female/i.test(
        name
      )
    ) {
      score += 32;
    }
    if (/Google US English/i.test(name)) score += 15;
    if (/Desktop|SAPI|eSpeak|Zira|David|Mark|Hazel/i.test(name)) score -= 20;
    if (v.localService) score -= 2;

    if (score > bestScore) {
      bestScore = score;
      best = v;
    }
  }

  return best ?? voices.find((v) => /^en/i.test(v.lang)) ?? voices[0];
}
