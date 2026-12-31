// Topic knowledge pack — behavioral & resume-project interviews.

import type { TopicKnowledgePack } from './knowledge-types';

export const BEHAVIORAL_PACK: TopicKnowledgePack = {
  key: 'behavioral',
  title: 'Behavioral & Project Deep-Dive',
  aliases: ['behavioral', 'behavioural', 'hr', 'soft skills', 'project', 'projects', 'resume', 'experience', 'behavioral interview', 'fit'],
  section: 'behavioral',
  defaultCodingLanguage: 'javascript',
  relatedPacks: ['system_design', 'nodejs', 'react'],
  overview:
    'Behavioral and resume interviews test whether the candidate can tell specific, truthful STAR stories about ownership, conflict, failure, and impact, and defend project decisions deeply.',
  coreKnowledge: [
    'STAR / STAR-L: Situation, Task, Action, Result (+ Learning); be specific about personal actions vs team actions, quantify results, keep answers 1.5-3 minutes, end with reflection.',
    'Common themes: ownership, leadership without authority, conflict/disagreement, failure and learning, ambiguity, prioritization under deadlines, mentoring, cross-team collaboration, customer focus, inclusivity.',
    'Resume deep-dive: for each project, know goal, users, scale (traffic/data/users), constraints, your specific contribution, architecture/tech choices and alternatives, hardest bug, metrics, what you would change now.',
    'Evaluating claims: ask follow-ups for numbers, trade-offs, what the candidate personally did, and counterfactuals; strong candidates admit uncertainty and trade-offs instead of overclaiming.',
    'Red flags: fabricated specifics, blaming everyone else, no measurable impact, shallow “we used X” answers without why, inability to explain code/decisions they claim to own.',
    'Interviewer etiquette: let the candidate finish, ask one probe at a time, probe past the first summary, and do not suggest answers.',
  ],
  commonMistakes: [
    'Telling vague stories without a concrete situation or measurable result.',
    'Saying “we” for everything, hiding personal ownership.',
    'Choosing a conflict story where the candidate was clearly right and the other person was irrational.',
    'Overclaiming metrics or technologies without being able to explain the details.',
    'Giving generic strengths/weaknesses without evidence.',
  ],
  technicalQuestions: [
    {
      id: 'beh-tell-me-about-yourself',
      title: 'Tell Me About Yourself',
      prompt: 'Tell me about yourself and walk me through the most relevant parts of your background for this role.',
      difficulty: 'easy',
      answerPoints: [
        'Structured narrative (present -> past -> future): current role/focus, 2-3 relevant experiences with concrete impact, why this role/company.',
        'Highlights specific technologies/projects that map to the job, with numbers where possible.',
        'Concise (2-3 minutes), confident, not a life history or resume recitation.',
        'Signals communication clarity and preparation about the company/role.',
      ],
      followUps: [
        'Which of those experiences is most relevant to this role, and why?',
        'What kind of impact are you looking for next?',
      ],
    },
    {
      id: 'beh-hardest-project',
      title: 'Most Challenging Project (Resume Deep-Dive)',
      prompt: 'Pick the most technically challenging project on your resume. What was the problem, what did you build, what decisions did you make, and what was the measurable result?',
      difficulty: 'medium',
      answerPoints: [
        'Clear context: problem, users, scale, constraints, team size, candidate’s specific role.',
        'Technical decisions with alternatives and trade-offs; architecture in candidate’s own words.',
        'Hardest bug or obstacle, how it was diagnosed and resolved.',
        'Quantified outcome and what they would do differently; handles deep follow-ups on anything they claim to have built.',
      ],
      followUps: [
        'Why did you choose that approach over the main alternative?',
        'What was the hardest bug, and how did you find its root cause?',
        'If you rebuilt it today, what would you change?',
      ],
    },
    {
      id: 'beh-conflict',
      title: 'Disagreement or Conflict with a Teammate',
      prompt: 'Tell me about a time you disagreed with a teammate or stakeholder. How did you handle it, and what was the outcome?',
      difficulty: 'medium',
      answerPoints: [
        'STAR with a real, substantive disagreement (technical approach, priorities, design) — not a personality clash.',
        'Shows curiosity about the other perspective, uses data/prototypes/trade-off discussion rather than authority.',
        'Outcome includes the decision and maintaining the working relationship; takes some responsibility rather than blaming.',
        'Reflects on what they learned about communication or disagreement.',
      ],
      followUps: [
        'What was the strongest argument on the other side?',
        'What would you do differently in that conversation?',
      ],
    },
    {
      id: 'beh-failure',
      title: 'Failure and What You Learned',
      prompt: 'Tell me about a time you failed or made a mistake at work. What happened, what was your role, and what did you change afterwards?',
      difficulty: 'medium',
      answerPoints: [
        'Picks a genuine, meaningful failure with real consequences — not a humblebrag.',
        'Takes clear ownership without excessive blame on others or circumstances.',
        'Shows how they detected and mitigated the failure, communicated it, and remediated.',
        'Demonstrates concrete behavior change or systemic fix afterward.',
      ],
      followUps: [
        'How did you communicate the mistake to stakeholders?',
        'What systemic change did you make so it would not happen again?',
      ],
    },
    {
      id: 'beh-prioritization-ambiguity',
      title: 'Deadline Pressure and Ambiguous Requirements',
      prompt: 'Describe a time you had to deliver under a tight deadline with unclear or shifting requirements. How did you prioritize and communicate trade-offs?',
      difficulty: 'medium',
      answerPoints: [
        'Clarifies the goal and constraints, negotiates scope (must-have vs nice-to-have), breaks work down, communicates early and often.',
        'Makes explicit trade-offs (quality, scope, time) and aligns stakeholders on what is deferred.',
        'Keeps quality bar for critical paths, prevents burnout, uses incremental delivery or feature flags.',
        'Reflects on result and how they would plan differently.',
      ],
      followUps: [
        'How did you decide what to cut?',
        'What did you communicate to stakeholders when it looked like you might miss the date?',
      ],
    },
    {
      id: 'beh-ownership-mentoring',
      title: 'Ownership and Helping Others Succeed',
      prompt: 'Tell me about a time you took ownership beyond your assigned task, or helped a teammate grow. What did you do and what was the impact?',
      difficulty: 'medium',
      answerPoints: [
        'Shows initiative on a real gap or risk (not just working overtime).',
        'Concrete actions: proposing a fix, improving docs/tooling/onboarding, code reviews, pairing, or unblocking others.',
        'Impact for the team/customer, not only for the candidate (e.g., reduced incidents, faster onboarding).',
        'Humility and awareness of when to involve others.',
      ],
      followUps: [
        'What was the measurable impact?',
        'How did you balance that with your assigned responsibilities?',
      ],
    },
  ],
  codingQuestionIds: ['two-sum', 'debounce'],
  systemDesignQuestionIds: ['sd-incident-process', 'sd-notifications'],
};
