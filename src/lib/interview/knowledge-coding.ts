// Coding-test knowledge bank: realistic interview problems with TODO-only starter stubs.
// Reference solutions live ONLY in `answerPoints` (private interviewer notes), never in starter code.

import type { KnowledgeCodingQuestion } from './knowledge-types';

const SQL_STARTER = `-- TODO: Replace this placeholder with your solution query.
-- Available tables:
--   employees(id, name, salary, department_id, manager_id, hire_date)
--   departments(id, name, location)
--   customers(id, name, email, country)
--   orders(id, customer_id, order_date, amount, status)
SELECT 1 AS todo;
`;

export const CODING_BANK: KnowledgeCodingQuestion[] = [
  {
    id: 'two-sum',
    title: 'Two Sum',
    prompt: 'Given an array of integers nums and an integer target, return the indices of the two numbers that add up to target in O(n) time.',
    displayText: `Given an array of integers nums and an integer target, return the indices of the two numbers such that they add up to target.

Requirements:
• Each input has exactly one solution, and you may not use the same element twice.
• Return the indices in any order.
• Target complexity: O(n) time.

Example 1: nums = [2, 7, 11, 15], target = 9 -> [0, 1]
Example 2: nums = [3, 2, 4], target = 6 -> [1, 2]
Example 3: nums = [3, 3], target = 6 -> [0, 1]`,
    difficulty: 'easy',
    tags: ['python', 'javascript', 'typescript', 'java', 'cpp', 'c', 'golang', 'rust', 'csharp', 'dsa', 'nodejs', 'react', 'os', 'networks', 'cloud', 'ml', 'behavioral'],
    defaultLanguage: 'javascript',
    functionName: 'twoSum',
    parameters: 'nums, target',
    hints: [
      'Scan the array once and store each value with its index in a hash map.',
      'Before storing nums[i], check whether target - nums[i] is already in the map.',
    ],
    examples: [
      { input: 'nums = [2, 7, 11, 15], target = 9', output: '[0, 1]', explanation: 'nums[0] + nums[1] = 2 + 7 = 9.' },
      { input: 'nums = [3, 2, 4], target = 6', output: '[1, 2]' },
    ],
    constraints: ['2 <= nums.length <= 10^5', 'Exactly one valid answer exists', 'O(n) time, O(n) space'],
    testCases: [
      { id: 'tc1', input: 'nums=[2,7,11,15], target=9', expectedOutput: '[0,1]', description: 'Basic pair' },
      { id: 'tc2', input: 'nums=[3,3], target=6', expectedOutput: '[0,1]', description: 'Duplicate values' },
      { id: 'tc3', input: 'nums=[-3,4,3,90], target=0', expectedOutput: '[0,2]', description: 'Negative numbers' },
    ],
    answerPoints: [
      'Use a hash map value -> index; for each num compute complement = target - num.',
      'If complement is already in the map, return [map[complement], i]; otherwise store map[num] = i.',
      'O(n) time, O(n) space. A brute-force O(n^2) nested loop is correct but does not meet the stated target.',
      'Edge cases: duplicate values, negative numbers, and the pair being the last two elements.',
    ],
    complexity: 'O(n) time, O(n) space',
  },
  {
    id: 'valid-parentheses',
    title: 'Valid Parentheses',
    prompt: 'Given a string containing only brackets, determine whether the brackets are validly balanced using a stack.',
    displayText: `Given a string s containing just the characters '(', ')', '{', '}', '[' and ']', determine if the input string is valid.

A string is valid if:
1. Open brackets are closed by the same type of bracket.
2. Open brackets are closed in the correct order.
3. Every closing bracket has a matching opening bracket.

Example 1: s = "()" -> true
Example 2: s = "()[]{}" -> true
Example 3: s = "(]" -> false
Example 4: s = "([)]" -> false`,
    difficulty: 'easy',
    tags: ['python', 'javascript', 'typescript', 'java', 'cpp', 'c', 'golang', 'rust', 'csharp', 'dsa', 'nodejs', 'networks', 'cloud', 'behavioral'],
    defaultLanguage: 'javascript',
    functionName: 'isValid',
    parameters: 's',
    hints: [
      'Use a stack of opening brackets and a map from closing bracket to its matching opening bracket.',
      'At the end the stack must be empty; a closing bracket on an empty stack or a mismatch returns false.',
    ],
    examples: [
      { input: 's = "()[]{}"', output: 'true' },
      { input: 's = "([)]"', output: 'false' },
    ],
    constraints: ['1 <= s.length <= 10^4', 's consists only of ()[]{}', 'O(n) time, O(n) space'],
    answerPoints: [
      'Push opening brackets onto a stack; for a closing bracket, pop and verify it matches the expected opener.',
      'Return false immediately on a mismatch or when popping from an empty stack.',
      'Return true only if the stack is empty after processing every character.',
      'O(n) time, O(n) space. Edge cases: single closing bracket, odd length string, deeply nested valid string.',
    ],
    complexity: 'O(n) time, O(n) space',
  },
  {
    id: 'merge-intervals',
    title: 'Merge Intervals',
    prompt: 'Given an array of intervals, merge all overlapping intervals and return the non-overlapping result.',
    displayText: `Given an array of intervals where intervals[i] = [start, end], merge all overlapping intervals and return an array of the non-overlapping intervals that cover all input intervals.

Example 1: intervals = [[1,3],[2,6],[8,10],[15,18]] -> [[1,6],[8,10],[15,18]]
Example 2: intervals = [[1,4],[4,5]] -> [[1,5]]

Note: Touching intervals like [1,4] and [4,5] count as overlapping.`,
    difficulty: 'medium',
    tags: ['python', 'javascript', 'typescript', 'java', 'cpp', 'golang', 'rust', 'csharp', 'dsa', 'system_design'],
    defaultLanguage: 'javascript',
    functionName: 'merge',
    parameters: 'intervals',
    hints: [
      'Sort the intervals by start time first.',
      'Keep a result list; if the current interval starts before or at the end of the last merged interval, extend the end with max().',
    ],
    examples: [
      { input: 'intervals = [[1,3],[2,6],[8,10],[15,18]]', output: '[[1,6],[8,10],[15,18]]', explanation: '[1,3] and [2,6] overlap and merge into [1,6].' },
      { input: 'intervals = [[1,4],[4,5]]', output: '[[1,5]]' },
    ],
    constraints: ['1 <= intervals.length <= 10^4', '0 <= start <= end <= 10^4', 'O(n log n) time'],
    answerPoints: [
      'Sort intervals by start ascending: O(n log n).',
      'Iterate and merge into the last result interval when current.start <= last.end; update last.end = max(last.end, current.end).',
      'Otherwise push the current interval as a new merged interval.',
      'Edge cases: single interval, nested intervals (e.g. [1,10] contains [2,3]), touching intervals [1,4] and [4,5], already sorted/unsorted input.',
      'O(n log n) time, O(n) extra space (or O(log n) sorting stack).',
    ],
    complexity: 'O(n log n) time, O(n) space',
  },
  {
    id: 'binary-search',
    title: 'Binary Search',
    prompt: 'Given a sorted array and a target, return the index of the target in O(log n) time or -1 if absent.',
    displayText: `Given an array of integers nums sorted in ascending order and an integer target, return the index of target if it exists, otherwise return -1.

You must write an algorithm with O(log n) runtime complexity.

Example 1: nums = [-1,0,3,5,9,12], target = 9 -> 4
Example 2: nums = [-1,0,3,5,9,12], target = 2 -> -1`,
    difficulty: 'easy',
    tags: ['python', 'javascript', 'typescript', 'java', 'cpp', 'c', 'golang', 'rust', 'csharp', 'dsa', 'os'],
    defaultLanguage: 'javascript',
    functionName: 'search',
    parameters: 'nums, target',
    hints: [
      'Maintain inclusive low and high pointers and loop while low <= high.',
      'Use mid = low + Math.floor((high - low) / 2) to avoid overflow in fixed-width integer languages.',
    ],
    examples: [
      { input: 'nums = [-1,0,3,5,9,12], target = 9', output: '4', explanation: '9 is at index 4.' },
      { input: 'nums = [-1,0,3,5,9,12], target = 2', output: '-1' },
    ],
    constraints: ['1 <= nums.length <= 10^4', 'nums is sorted ascending', 'O(log n) time'],
    answerPoints: [
      'Inclusive two-pointer binary search: while low <= high, compute mid, compare nums[mid] with target.',
      'If equal return mid; if nums[mid] < target set low = mid + 1; else set high = mid - 1.',
      'Return -1 after the loop. O(log n) time, O(1) space.',
      'Edge cases: empty array, single element, target smaller/larger than all values, duplicate values (any valid index).',
    ],
    complexity: 'O(log n) time, O(1) space',
  },
  {
    id: 'maximum-subarray',
    title: 'Maximum Subarray (Kadane)',
    prompt: 'Given an integer array nums, find the contiguous subarray with the largest sum and return that sum.',
    displayText: `Given an integer array nums, find the contiguous subarray (containing at least one number) which has the largest sum and return its sum.

Example 1: nums = [-2,1,-3,4,-1,2,1,-5,4] -> 6
Explanation: [4,-1,2,1] has sum 6.
Example 2: nums = [1] -> 1
Example 3: nums = [5,4,-1,7,8] -> 23`,
    difficulty: 'medium',
    tags: ['python', 'javascript', 'typescript', 'java', 'cpp', 'golang', 'rust', 'csharp', 'dsa'],
    defaultLanguage: 'javascript',
    functionName: 'maxSubArray',
    parameters: 'nums',
    hints: [
      'Kadane algorithm: at each element decide whether to extend the current subarray or start fresh.',
      'Track currentSum = max(nums[i], currentSum + nums[i]) and update best = max(best, currentSum).',
    ],
    examples: [
      { input: 'nums = [-2,1,-3,4,-1,2,1,-5,4]', output: '6' },
      { input: 'nums = [5,4,-1,7,8]', output: '23' },
    ],
    constraints: ['1 <= nums.length <= 10^5', '-10^4 <= nums[i] <= 10^4', 'O(n) time'],
    answerPoints: [
      'Kadane algorithm: iterate once, currentSum = max(num, currentSum + num), best = max(best, currentSum).',
      'Initialize both current and best to nums[0] (or -Infinity / first element) to handle all-negative arrays.',
      'Return best. O(n) time, O(1) space.',
      'Edge cases: all negative numbers (answer is the largest single element), single element, zeros.',
      'Divide and conquer O(n log n) is an acceptable alternative but not optimal.',
    ],
    complexity: 'O(n) time, O(1) space',
  },
  {
    id: 'longest-substring-unique',
    title: 'Longest Substring Without Repeating Characters',
    prompt: 'Given a string s, find the length of the longest substring without repeating characters.',
    displayText: `Given a string s, find the length of the longest substring without repeating characters.

Example 1: s = "abcabcbb" -> 3 ("abc")
Example 2: s = "bbbbb" -> 1 ("b")
Example 3: s = "pwwkew" -> 3 ("wke")`,
    difficulty: 'medium',
    tags: ['python', 'javascript', 'typescript', 'java', 'cpp', 'golang', 'rust', 'csharp', 'dsa', 'networks'],
    defaultLanguage: 'javascript',
    functionName: 'lengthOfLongestSubstring',
    parameters: 's',
    hints: [
      'Use a sliding window with a map from character to its most recent index.',
      'When a duplicate is seen, jump the left pointer to max(left, lastIndex + 1).',
    ],
    examples: [
      { input: 's = "abcabcbb"', output: '3' },
      { input: 's = "pwwkew"', output: '3' },
    ],
    constraints: ['0 <= s.length <= 10^5', 's contains ASCII/Unicode characters', 'O(n) time'],
    answerPoints: [
      'Sliding window + hash map of last seen index; left pointer only moves forward.',
      'For each right, if s[right] was seen at index >= left, set left = lastIndex + 1; update best = max(best, right - left + 1).',
      'O(n) time, O(min(n, alphabet)) space.',
      'Edge cases: empty string (0), all identical characters (1), spaces/symbols.',
    ],
    complexity: 'O(n) time, O(min(n, alphabet)) space',
  },
  {
    id: 'lru-cache',
    title: 'LRU Cache',
    prompt: 'Implement a Least Recently Used (LRU) cache with get and put in O(1) average time.',
    displayText: `Design a data structure that follows the Least Recently Used (LRU) cache constraint.

Implement an LRUCache class:
• LRUCache(int capacity) initializes the cache with positive size capacity.
• get(key) returns the value of the key if it exists, otherwise -1.
• put(key, value) updates the value if key exists, otherwise inserts the key-value pair. If the number of keys exceeds capacity, evict the least recently used key.

Both get and put must run in O(1) average time complexity.`,
    difficulty: 'medium',
    tags: ['python', 'javascript', 'typescript', 'java', 'cpp', 'golang', 'rust', 'csharp', 'dsa', 'system_design', 'os', 'cloud'],
    defaultLanguage: 'python',
    hints: [
      'Combine a hash map for O(1) lookup with a doubly linked list for O(1) recency updates.',
      'In Python, collections.OrderedDict with move_to_end and popitem(last=False) implements exactly this.',
    ],
    examples: [
      { input: 'LRUCache(2); put(1,1); put(2,2); get(1); put(3,3); get(2)', output: '1, then -1 (key 2 was evicted)' },
    ],
    constraints: ['1 <= capacity <= 3000', '0 <= key <= 10^4', 'get and put must be O(1) average'],
    starterByLang: {
      python: `# LRU Cache: implement get(key) -> int and put(key, value) -> None in O(1) average time.
class LRUCache:
    def __init__(self, capacity: int):
        self.capacity = capacity
        # TODO: initialize your data structures (hash map + doubly linked list / OrderedDict)

    def get(self, key: int) -> int:
        # TODO: return the value if present and mark as recently used, else -1
        pass

    def put(self, key: int, value: int) -> None:
        # TODO: insert/update the key and evict the least recently used entry when full
        pass

# Test your implementation with sample operations.
`,
      javascript: `// LRU Cache: implement get(key) and put(key, value) in O(1) average time.
class LRUCache {
  constructor(capacity) {
    this.capacity = capacity;
    // TODO: initialize your data structures (Map preserves insertion order in JS)
  }

  get(key) {
    // TODO: return the value if present and mark as recently used, else -1
  }

  put(key, value) {
    // TODO: insert/update the key and evict the least recently used entry when full
  }
}

// Test your implementation with sample operations.
`,
      typescript: `// LRU Cache: implement get(key) and put(key, value) in O(1) average time.
class LRUCache {
  constructor(private capacity: number) {
    // TODO: initialize your data structures
  }

  get(key: number): number {
    // TODO: return the value if present and mark as recently used, else -1
    return -1;
  }

  put(key: number, value: number): void {
    // TODO: insert/update the key and evict the least recently used entry when full
  }
}

// Test your implementation with sample operations.
`,
    },
    answerPoints: [
      'Combine a hash map (key -> node) with a doubly linked list of nodes ordered from most to least recently used.',
      'get: lookup node in map; if absent return -1; move node to the front (most recent); return value. O(1).',
      'put: if key exists update value and move to front; else create node at front, add to map, and if size > capacity remove the tail node from both list and map. O(1).',
      'Python collections.OrderedDict or JS Map insertion-order deletion/re-insertion are valid shortcuts if explained.',
      'Edge cases: updating existing key, capacity 1, interleaved get/put operations. O(1) time per operation, O(capacity) space.',
    ],
    complexity: 'O(1) per get/put, O(capacity) space',
  },
  {
    id: 'group-anagrams',
    title: 'Group Anagrams',
    prompt: 'Given an array of strings, group the anagrams together.',
    displayText: `Given an array of strings strs, group the anagrams together. You may return the answer in any order.

An anagram is a word formed by rearranging all the letters of another word using every letter exactly once.

Example 1: strs = ["eat","tea","tan","ate","nat","bat"]
Output: [["eat","tea","ate"],["tan","nat"],["bat"]]
Example 2: strs = [""] -> [[""]]
Example 3: strs = ["a"] -> [["a"]]`,
    difficulty: 'medium',
    tags: ['python', 'javascript', 'typescript', 'java', 'cpp', 'golang', 'rust', 'csharp', 'dsa'],
    defaultLanguage: 'java',
    functionName: 'groupAnagrams',
    parameters: 'strs',
    hints: [
      'Two strings are anagrams if their sorted character sequences are equal.',
      'Use a hash map from a canonical key (sorted string or 26-length count signature) to a list of words.',
    ],
    examples: [
      { input: 'strs = ["eat","tea","tan","ate","nat","bat"]', output: '[["eat","tea","ate"],["tan","nat"],["bat"]]' },
    ],
    constraints: ['1 <= strs.length <= 10^4', '0 <= strs[i].length <= 100', 'strs[i] consists of lowercase English letters'],
    answerPoints: [
      'Use a hash map keyed by a canonical signature: sorted characters of each string, or a 26-length count vector.',
      'Append each word to the bucket for its key, then return all bucket values.',
      'Time O(n * k log k) with sorting, or O(n * k) with character counts, where k is max word length. Space O(n * k).',
      'Edge cases: empty string, single string, duplicate words.',
    ],
    complexity: 'O(n * k log k) or O(n * k) with counting',
  },
  {
    id: 'top-k-frequent',
    title: 'Top K Frequent Elements',
    prompt: 'Given an integer array nums and an integer k, return the k most frequent elements.',
    displayText: `Given an integer array nums and an integer k, return the k most frequent elements. Return the answer in any order.

Example 1: nums = [1,1,1,2,2,3], k = 2 -> [1,2]
Example 2: nums = [1], k = 1 -> [1]

Aim for better than O(n log n) sorting of all elements (e.g., bucket sort or a min-heap of size k).`,
    difficulty: 'medium',
    tags: ['python', 'javascript', 'typescript', 'java', 'cpp', 'golang', 'rust', 'csharp', 'dsa', 'ml'],
    defaultLanguage: 'python',
    functionName: 'topKFrequent',
    parameters: 'nums, k',
    hints: [
      'First count frequencies with a hash map.',
      'Bucket sort by frequency gives O(n) time: buckets[freq] contains all numbers with that frequency.',
      'Alternatively maintain a min-heap of (frequency, value) with size k in O(n log k).',
    ],
    examples: [
      { input: 'nums = [1,1,1,2,2,3], k = 2', output: '[1,2]' },
      { input: 'nums = [1], k = 1', output: '[1]' },
    ],
    constraints: ['1 <= nums.length <= 10^5', 'k is in the range [1, number of distinct elements]', 'Answer is guaranteed unique'],
    answerPoints: [
      'Count frequencies with a hash map: O(n).',
      'Bucket sort approach: buckets indexed by frequency (1..n), iterate frequencies from high to low and collect k elements: O(n) time, O(n) space.',
      'Alternative: min-heap keyed by frequency, keep size k: O(n log k) time, O(n) space.',
      'Edge cases: k = 1, k = number of distinct elements, negative numbers, tie-free guarantee.',
    ],
    complexity: 'O(n) with bucket sort, O(n log k) with heap',
  },
  {
    id: 'flatten-nested-array',
    title: 'Flatten Deeply Nested Array',
    prompt: 'Write a function that flattens arbitrarily deeply nested arrays into a single flat array, without using Array.prototype.flat(Infinity).',
    displayText: `Write a function flatten(arr) that returns a new array with all nested arrays flattened to a single level, at any depth.

Do NOT use Array.prototype.flat(Infinity) (or your language's built-in deep flatten) — implement it with recursion or an explicit stack.

Example:
flatten([1, [2, [3, [4]], 5], [[6]]]) -> [1, 2, 3, 4, 5, 6]
flatten([]) -> []`,
    difficulty: 'medium',
    tags: ['javascript', 'typescript'],
    defaultLanguage: 'javascript',
    functionName: 'flatten',
    parameters: 'arr',
    hints: [
      'Use recursion for a concise solution, but discuss stack overflow risk for very deep nesting.',
      'An explicit stack avoids recursion depth limits and lets you preserve element order by pushing children in reverse.',
    ],
    examples: [
      { input: 'arr = [1, [2, [3, [4]], 5]]', output: '[1, 2, 3, 4, 5]' },
    ],
    constraints: ['Nested depth can be large', 'Do not mutate the input array', 'Do not use built-in deep flat'],
    answerPoints: [
      'Recursive solution: build result; for each item, if Array.isArray(item) recurse, else push item. O(n) time where n is total nodes.',
      'Iterative solution: stack initialized with input in reverse; pop, if array push its elements in reverse, else push to result. O(n) time and space.',
      'Edge cases: empty array, deeply nested arrays (stack overflow risk), preserving order, non-array values.',
    ],
    complexity: 'O(n) time, O(depth) or O(n) space',
  },
  {
    id: 'debounce',
    title: 'Implement Debounce',
    prompt: 'Implement a debounce utility that delays invoking a function until after a specified wait time has elapsed since the last call.',
    displayText: `Implement debounce(fn, wait) in JavaScript/TypeScript.

Requirements:
• Calling the returned function repeatedly within wait ms should reset the timer, so fn only runs once after calls stop.
• Pass the latest arguments through to fn and preserve the this context.
• Optional: support a cancel() method to clear a pending invocation.

Example:
const log = debounce(console.log, 200);
log("a"); log("b"); log("c");
// After 200ms of silence, only log("c") is called.`,
    difficulty: 'medium',
    tags: ['javascript', 'typescript', 'nodejs', 'react'],
    defaultLanguage: 'javascript',
    functionName: 'debounce',
    parameters: 'fn, wait',
    hints: [
      'Keep a timer variable in the closure; clearTimeout it on each call before setting a new setTimeout.',
      'Use an arrow function inside setTimeout (or fn.apply(this, args)) to preserve context and latest arguments.',
    ],
    examples: [
      { input: 'debounced search while typing', output: 'API called once after user stops typing for the wait period' },
    ],
    constraints: ['Preserve this and latest arguments', 'Return a callable function', 'Optional cancel method'],
    answerPoints: [
      'Closure stores timeoutId; each call clears the previous timeout and schedules a new setTimeout that invokes fn with the latest args and correct this.',
      'Return the wrapper function; extra: attach wrapper.cancel = () => clearTimeout(timeoutId).',
      'Clarify difference vs throttle: debounce waits for silence, throttle limits rate to at most once per interval.',
      'Edge cases: leading-edge option, multiple rapid calls, cancel before firing, async functions returning promises.',
    ],
    complexity: 'O(1) per call, one pending timer',
  },
  {
    id: 'promise-pool',
    title: 'Async Promise Pool with Concurrency Limit',
    prompt: 'Implement an async task runner that executes task functions with a maximum concurrency limit and returns all results in original order.',
    displayText: `Write an async function promisePool(tasks, limit) that runs an array of async task functions with maximum concurrency.

Requirements:
• At any moment, at most "limit" tasks are actively running.
• As soon as one task completes, the next queued task starts.
• Return a promise that resolves with all results in the original task order (or rejects if any task rejects).
• Handle limit > tasks.length, limit = 1, and empty tasks.

Example:
promisePool([task1, task2, task3, task4], 2) -> runs at most 2 at a time.`,
    difficulty: 'hard',
    tags: ['javascript', 'typescript', 'nodejs'],
    defaultLanguage: 'javascript',
    functionName: 'promisePool',
    parameters: 'tasks, limit',
    hints: [
      'Store results in an array indexed by task position.',
      'Spawn Math.min(limit, tasks.length) worker loops; each worker pulls the next index, awaits the task, and loops until no tasks remain.',
    ],
    examples: [
      { input: 'tasks = [f1, f2, f3], limit = 2', output: 'resolves with [r1, r2, r3] in original order' },
    ],
    constraints: ['At most limit tasks run concurrently', 'Preserve result order', 'Reject if any task rejects'],
    answerPoints: [
      'Create results array of length tasks.length and a shared nextIndex pointer.',
      'Worker function loops while nextIndex < tasks.length: capture i = nextIndex++, await tasks[i](), store results[i].',
      'Launch min(limit, tasks.length) workers with Promise.all; await all workers then return results.',
      'Edge cases: empty tasks, limit <= 0 (validate or treat as 1), sync-throwing task functions, rejections (Promise.all rejects fast but already-running tasks continue).',
      'O(n) time over tasks, O(limit) concurrency, O(n) space for results.',
    ],
    complexity: 'O(n) task work, O(limit) active concurrency',
  },
  {
    id: 'rate-limiter-token-bucket',
    title: 'Token Bucket Rate Limiter',
    prompt: 'Implement a token bucket rate limiter class with an allow() method that returns whether a request is permitted at the current time.',
    displayText: `Implement a TokenBucket class:
• TokenBucket(capacity, refillRatePerSecond) initializes a bucket full of tokens.
• allow(timestampMs): returns true if at least one token is available (consumes one), otherwise false.
• Tokens refill continuously at refillRatePerSecond up to capacity.

Handle lazy refill: compute how many tokens to add based on elapsed time since the last call.

Example:
const limiter = new TokenBucket(2, 1); // capacity 2, 1 token/sec
allow(0) -> true (1 left)
allow(0) -> true (0 left)
allow(0) -> false
allow(1000) -> true (1 token refilled)`,
    difficulty: 'medium',
    tags: ['python', 'javascript', 'typescript', 'nodejs', 'system_design', 'cloud'],
    defaultLanguage: 'javascript',
    functionName: 'TokenBucket',
    parameters: 'capacity, refillRate',
    hints: [
      'Store current tokens (float) and lastRefillTime. On each allow, refill = elapsedSeconds * refillRate, cap at capacity.',
      'Clamp tokens at capacity so idle time does not accumulate unlimited burst credit.',
    ],
    examples: [
      { input: 'capacity=2, rate=1/s, calls at t=0,0,0,1000', output: 'true, true, false, true' },
    ],
    constraints: ['Capacity and refill rate are positive', 'Timestamps are milliseconds', 'Lazy refill on each allow() call'],
    answerPoints: [
      'State: tokens = capacity, lastRefill = start time, capacity, refillRate.',
      'On allow(now): elapsed = (now - lastRefill) / 1000; tokens = min(capacity, tokens + elapsed * refillRate); lastRefill = now.',
      'If tokens >= 1: tokens -= 1, return true; else return false.',
      'Explain distributed extension: store bucket state in Redis with Lua script for atomic refill+decrement; mention fixed vs sliding window alternatives.',
      'Edge cases: clock going backwards, fractional refill, capacity 1, burst behavior.',
    ],
    complexity: 'O(1) time per request, O(1) space per key',
  },
  {
    id: 'use-debounce-hook',
    title: 'Custom React useDebounce Hook',
    prompt: 'Implement a custom React hook useDebounce(value, delay) that returns a debounced version of value.',
    displayText: `Write a custom React hook useDebounce(value, delay = 500).

Requirements:
• Return a value that only updates after "delay" ms have passed without "value" changing.
• Clean up the previous timer on every value/delay change and on unmount.
• Explain why cleanup is essential and how this avoids stale updates.
• Bonus: show how you would use it for a debounced search input.`,
    difficulty: 'easy',
    tags: ['react', 'javascript', 'typescript'],
    defaultLanguage: 'javascript',
    functionName: 'useDebounce',
    parameters: 'value, delay',
    hints: [
      'Store the debounced value in useState and schedule setTimeout inside useEffect.',
      'Return a cleanup function from useEffect that calls clearTimeout(timer).',
    ],
    examples: [
      { input: 'const debouncedQuery = useDebounce(query, 400)', output: 'debouncedQuery updates 400ms after the last query change' },
    ],
    constraints: ['React functional component hook', 'Proper effect cleanup', 'No stale updates after unmount'],
    starterByLang: {
      javascript: `import { useState, useEffect } from "react";

// Implement useDebounce(value, delay) -> debouncedValue
function useDebounce(value, delay = 500) {
  // TODO: store a debounced value in state
  // TODO: schedule an update after "delay" ms and clear the timer on change/unmount
  return value;
}

// Usage example (for reference):
// const debouncedSearch = useDebounce(searchText, 400);
`,
      typescript: `import { useState, useEffect } from "react";

// Implement useDebounce<T>(value: T, delay?: number): T
function useDebounce<T>(value: T, delay = 500): T {
  // TODO: store a debounced value in state
  // TODO: schedule an update after "delay" ms and clear the timer on change/unmount
  return value;
}

// Usage example (for reference):
// const debouncedSearch = useDebounce(searchText, 400);
`,
    },
    answerPoints: [
      'const [debounced, setDebounced] = useState(value).',
      'useEffect(() => { const id = setTimeout(() => setDebounced(value), delay); return () => clearTimeout(id); }, [value, delay]).',
      'Cleanup prevents stale timers from firing after rapid changes or unmount, avoiding out-of-order updates and memory leaks.',
      'Initial render returns the initial value; updates lag by delay after last change. Using a custom hook keeps components reusable and testable.',
      'Bonus: use debounced value as a dependency of a fetch effect with AbortController cleanup.',
    ],
    complexity: 'O(1) per render, one timer',
  },
  {
    id: 'reverse-string-pointers',
    title: 'In-Place String Reversal with Pointers',
    prompt: 'Write a C/C++ function that reverses a null-terminated string in place using two pointers.',
    displayText: `Write a function reverseString(char *str) that reverses a null-terminated string in place.

Requirements:
• Modify the string in place using pointer arithmetic (no new buffer and no malloc).
• Handle NULL pointers and empty strings safely.
• Time O(n), auxiliary space O(1).`,
    difficulty: 'easy',
    tags: ['c', 'cpp'],
    defaultLanguage: 'c',
    starterByLang: {
      c: `#include <stdio.h>
#include <string.h>

void reverseString(char *str) {
    // TODO: reverse the null-terminated string in place using two pointers
    //       handle NULL and empty-string inputs safely
}

int main(void) {
    char sample[] = "Hello, Veyrivo";
    reverseString(sample);
    printf("%s\\n", sample);
    return 0;
}
`,
      cpp: `#include <iostream>
#include <cstring>
using namespace std;

void reverseString(char *str) {
    // TODO: reverse the null-terminated string in place using two pointers
    //       handle NULL and empty-string inputs safely
}

int main() {
    char sample[] = "Hello, Veyrivo";
    reverseString(sample);
    cout << sample << endl;
    return 0;
}
`,
    },
    hints: [
      'Use one pointer at the start and another at str + strlen(str) - 1, then swap and move inward.',
      'Check for NULL and an empty string before computing strlen.',
    ],
    examples: [
      { input: '"Hello, Veyrivo"', output: '"ovriveY ,olleH"' },
    ],
    constraints: ['O(n) time, O(1) auxiliary space', 'Pointers only, no dynamic allocation', 'Handle NULL and empty input'],
    answerPoints: [
      'Guard: if (str == NULL || *str == \'\\0\') return;',
      'left = str; right = str + strlen(str) - 1; while (left < right) swap(*left++, *right--).',
      'O(n) time, O(1) space. No new allocation.',
      'Edge cases: single character, even/odd length, empty string, NULL.',
    ],
    complexity: 'O(n) time, O(1) space',
  },
  {
    id: 'dynamic-array-c',
    title: 'Dynamic Array with realloc',
    prompt: 'Implement a resizable integer array in C with init, push and free functions using a capacity-doubling strategy.',
    displayText: `Implement a dynamic array (vector) in C that grows automatically when full.

Define a struct DynamicArray:
• int *data; size_t size; size_t capacity;

Implement:
1. void daInit(DynamicArray *da, size_t initialCapacity)
2. void daPush(DynamicArray *da, int value)
3. void daFree(DynamicArray *da)

When full, double capacity with realloc and verify allocation success. Free all memory and reset pointers.`,
    difficulty: 'medium',
    tags: ['c'],
    defaultLanguage: 'c',
    starterByLang: {
      c: `#include <stdio.h>
#include <stdlib.h>
#include <stdbool.h>

typedef struct {
    int *data;
    size_t size;
    size_t capacity;
} DynamicArray;

bool daInit(DynamicArray *da, size_t initialCapacity) {
    // TODO: allocate initial storage and initialize fields
    return false;
}

bool daPush(DynamicArray *da, int value) {
    // TODO: append a value; if full, double capacity with realloc and check for failure
    return false;
}

void daFree(DynamicArray *da) {
    // TODO: release memory and reset fields to avoid dangling pointers
}

int main(void) {
    DynamicArray da;
    daInit(&da, 2);
    for (int i = 1; i <= 8; i++) daPush(&da, i * 10);
    for (size_t i = 0; i < da.size; i++) printf("%d ", da.data[i]);
    printf("\\n");
    daFree(&da);
    return 0;
}
`,
    },
    hints: [
      'Check the return value of malloc/realloc before overwriting the existing pointer — use a temporary pointer.',
      'realloc failure leaves the original block valid, so do not lose the old pointer.',
    ],
    examples: [
      { input: 'push 8 values into initial capacity 2', output: 'capacity grows 2 -> 4 -> 8' },
    ],
    constraints: ['O(1) amortized push', 'Handle allocation failure', 'No leaks or dangling pointers'],
    answerPoints: [
      'daInit: capacity = max(initialCapacity, 1); data = malloc(capacity * sizeof(int)); size = 0.',
      'daPush: if size == capacity, newCap = capacity * 2; tmp = realloc(data, newCap * sizeof(int)); if !tmp return false; data = tmp; capacity = newCap. Then data[size++] = value.',
      'daFree: free(data); data = NULL; size = capacity = 0.',
      'Amortized O(1) push because doubling gives O(n) total copies over n pushes.',
      'Edge cases: initial capacity 0, huge size overflow in capacity * sizeof(int), allocation failure, realloc shuffle.',
    ],
    complexity: 'O(1) amortized push, O(n) space',
  },
  {
    id: 'go-worker-pool',
    title: 'Go Worker Pool',
    prompt: 'Implement a worker pool in Go that processes jobs using a fixed number of worker goroutines and collects all results.',
    displayText: `Implement a worker pool in Go.

Requirements:
• Spawn a fixed number of workers (e.g., 3) reading jobs from a channel.
• Send N jobs (integers) and have each worker compute a result (e.g., square) and send it to a results channel.
• Close channels properly and avoid goroutine leaks or deadlock.
• Hint: use sync.WaitGroup to wait for workers before closing the results channel.`,
    difficulty: 'medium',
    tags: ['go', 'golang'],
    defaultLanguage: 'go',
    starterByLang: {
      go: `package main

import (
	"fmt"
	"sync"
)

func main() {
	jobs := make(chan int, 10)
	results := make(chan int, 10)

	// TODO: start a fixed number of worker goroutines with a sync.WaitGroup
	// TODO: each worker should square jobs and send results
	// TODO: send jobs, close jobs, wait for workers, close results, print results

	_ = sync.WaitGroup{}
	fmt.Println("worker pool not implemented yet")
}
`,
    },
    hints: [
      'Only the sender should close the jobs channel; only close results after all workers finish (WaitGroup.Wait in a goroutine).',
      'Buffer channels or use a separate goroutine to avoid deadlock when sending jobs and collecting results.',
    ],
    examples: [
      { input: 'jobs = [1,2,3,4,5], workers = 3', output: 'results = [1,4,9,16,25] in any order' },
    ],
    constraints: ['Fixed worker count', 'No goroutine leaks', 'Proper channel closing'],
    answerPoints: [
      'Create jobs and results channels; start N workers, each ranging over jobs and writing result to results.',
      'Use sync.WaitGroup: wg.Add(N), each worker defers wg.Done(), then launch a goroutine that does wg.Wait() and closes(results).',
      'Producer sends jobs then closes(jobs); main ranges results to collect outputs.',
      'Explain why closing results in a separate goroutine is needed (closing immediately could send on closed channel).',
      'Edge cases: zero jobs, workers > jobs, unbuffered channels, context cancellation.',
    ],
    complexity: 'O(jobs) work, O(workers) concurrency',
  },
  {
    id: 'most-common-word',
    title: 'Most Common Non-Banned Word',
    prompt: 'Given a paragraph string and a list of banned words, return the most frequent word that is not banned.',
    displayText: `Given a string paragraph and a string array of banned words, return the most frequent word that is not banned. It is guaranteed there is at least one non-banned word.

Words are case-insensitive and separated by spaces or punctuation. Return the answer in lowercase.

Example:
paragraph = "Bob hit a ball, the hit BALL flew far after it was hit.", banned = ["hit"]
Output: "ball"

Explanation: "hit" occurs 3 times but is banned; "ball" occurs 2 times and is the most frequent non-banned word.`,
    difficulty: 'medium',
    tags: ['python', 'typescript', 'javascript'],
    defaultLanguage: 'python',
    functionName: 'mostCommonWord',
    parameters: 'paragraph, banned',
    hints: [
      'Normalize to lowercase and split words using a regular expression like [a-z]+.',
      'Count with a hash map, skip banned words, then take the key with the maximum count.',
    ],
    examples: [
      { input: 'paragraph = "Bob hit a ball, the hit BALL flew far after it was hit.", banned = ["hit"]', output: '"ball"' },
    ],
    constraints: ['1 <= paragraph.length <= 1000', 'All words are lowercase after normalization', 'Answer is unique'],
    answerPoints: [
      'Normalize: lowercase and extract words with regex [a-z]+ (Python re.findall / JS match).',
      'Build a set of banned words and a frequency map of non-banned words.',
      'Return the word with maximum frequency (max over counts).',
      'O(n) time where n is paragraph length, O(n) space.',
      'Edge cases: punctuation attached to words, duplicate banned entries, case differences, single word.',
    ],
    complexity: 'O(n) time, O(n) space',
  },
  {
    id: 'sql-second-highest-salary',
    title: 'Second Highest Salary',
    prompt: 'Write a SQL query to report the second highest distinct salary from the employees table, returning NULL if it does not exist.',
    displayText: `Table: employees (id, name, salary, department_id, manager_id, hire_date)

Write a SQL query to report the second highest distinct salary from the employees table. If there is no second highest salary, the query should report NULL.

Return a single column named SecondHighestSalary.

Example: salaries [95000, 80000, 110000, 105000, 72000, 95000, 88000] -> 105000.`,
    difficulty: 'medium',
    tags: ['sql'],
    defaultLanguage: 'sql',
    fixedLanguage: 'sql',
    schema: 'employees(id, name, salary, department_id, manager_id, hire_date)',
    hints: [
      'Option 1: SELECT MAX(salary) WHERE salary < (SELECT MAX(salary) FROM employees) with a subquery wrapper to return NULL when empty.',
      'Option 2: Use DENSE_RANK() OVER (ORDER BY salary DESC) and filter rank = 2, again wrapping to guarantee a NULL row.',
    ],
    examples: [
      { input: 'employees salaries: 95000, 80000, 110000, 105000, 72000, 95000, 88000', output: '105000' },
    ],
    constraints: ['Must return NULL if no second highest distinct salary exists', 'Column name must be SecondHighestSalary', 'Handle duplicate salaries'],
    answerPoints: [
      'Approach A: SELECT (SELECT MAX(salary) FROM employees WHERE salary < (SELECT MAX(salary) FROM employees)) AS SecondHighestSalary;',
      'Approach B: use DENSE_RANK() OVER (ORDER BY salary DESC) in a CTE/subquery, filter rank = 2, and wrap with a scalar subquery so missing rows yield NULL.',
      'Do not use LIMIT 1 OFFSET 1 alone without DISTINCT and a NULL-wrapping outer select; duplicates and empty results break it.',
      'Explain why RANK vs DENSE_RANK matters with duplicate salaries.',
    ],
    complexity: 'O(n log n) with sort/window or O(n) with two scans',
  },
  {
    id: 'sql-department-top-earners',
    title: 'Department Top Earners',
    prompt: 'Write a SQL query to find the highest-paid employee(s) in each department.',
    displayText: `Tables:
• employees(id, name, salary, department_id, manager_id, hire_date)
• departments(id, name, location)

Write a SQL query to find the employees who have the highest salary in each department.
Return columns: Department, Employee, Salary. Order by Department name.

Include ties if multiple employees share the top salary in a department.`,
    difficulty: 'medium',
    tags: ['sql'],
    defaultLanguage: 'sql',
    fixedLanguage: 'sql',
    schema: 'employees(id, name, salary, department_id, manager_id, hire_date), departments(id, name, location)',
    hints: [
      'Compute MAX(salary) per department_id in a subquery, then join back on both department_id and salary.',
      'Window function alternative: DENSE_RANK() OVER (PARTITION BY department_id ORDER BY salary DESC) = 1.',
    ],
    examples: [
      { input: 'employees + departments seed tables', output: 'Engineering | Alice Johnson | 95000; Marketing | Fiona Gallagher | 95000; Product | Charlie Brown | 110000' },
    ],
    constraints: ['Include ties for top salary', 'Order by department name', 'Handle departments correctly'],
    answerPoints: [
      'Approach A: join employees to departments, then filter WHERE (department_id, salary) IN (SELECT department_id, MAX(salary) FROM employees GROUP BY department_id).',
      'Approach B: DENSE_RANK() OVER (PARTITION BY department_id ORDER BY salary DESC) = 1 in a CTE, then join departments.',
      'Both include ties. GROUP BY + MAX is portable; window functions are cleaner for top-N per group.',
      'Explain NULL handling if department_id is nullable and why INNER JOIN drops unmatched departments.',
    ],
    complexity: 'O(n log n) with window sort',
  },
  {
    id: 'sql-customer-spend',
    title: 'Customer Spend and Order Counts',
    prompt: 'Write a SQL query that lists every customer with total completed spend and completed order count, including customers with zero orders.',
    displayText: `Tables:
• customers(id, name, email, country)
• orders(id, customer_id, order_date, amount, status)

Write a query returning: CustomerName, TotalSpent, OrderCount for ALL customers.
• Only count orders with status = 'completed'.
• Customers with no completed orders must show 0 and 0.
• Sort by TotalSpent descending.`,
    difficulty: 'easy',
    tags: ['sql'],
    defaultLanguage: 'sql',
    fixedLanguage: 'sql',
    schema: 'customers(id, name, email, country), orders(id, customer_id, order_date, amount, status)',
    hints: [
      'Use a LEFT JOIN from customers to orders so customers without orders are preserved.',
      'Aggregate with COALESCE(SUM(CASE WHEN o.status = ...)), 0) and COUNT(CASE WHEN ...).',
    ],
    examples: [
      { input: 'customers 1..5, orders 101..106 with mixed statuses', output: 'Acme Corp | 4650.50 | 2' },
    ],
    constraints: ['Include zero-order customers', 'Count only completed orders', 'Sort by TotalSpent DESC'],
    answerPoints: [
      'LEFT JOIN orders o ON o.customer_id = c.id.',
      'TotalSpent = COALESCE(SUM(CASE WHEN o.status = \'completed\' THEN o.amount ELSE 0 END), 0).',
      'OrderCount = COUNT(CASE WHEN o.status = \'completed\' THEN o.id END) — COUNT ignores NULLs.',
      'GROUP BY c.id, c.name; ORDER BY TotalSpent DESC.',
      'Explain why filtering o.status = completed in WHERE would wrongly turn the LEFT JOIN into an INNER JOIN.',
    ],
    complexity: 'O(n) scan + O(n log n) sort',
  },
];

const CODING_BY_ID = new Map(CODING_BANK.map((q) => [q.id, q]));

export function getCodingQuestionById(id: string): KnowledgeCodingQuestion | undefined {
  return CODING_BY_ID.get(id);
}

export function normalizeCodingLanguage(lang?: string): string {
  const l = (lang || '').toLowerCase().trim();
  const aliases: Record<string, string> = {
    js: 'javascript',
    node: 'javascript',
    nodejs: 'javascript',
    'node.js': 'javascript',
    ts: 'typescript',
    py: 'python',
    python3: 'python',
    'c++': 'cpp',
    'c#': 'csharp',
    cs: 'csharp',
    golang: 'go',
    'c language': 'c',
    none: 'javascript',
  };
  return aliases[l] || l || 'javascript';
}

function toSnakeCase(name: string): string {
  return name.replace(/([a-z0-9])([A-Z])/g, '$1_$2').toLowerCase();
}

function genericStarter(q: KnowledgeCodingQuestion, lang: string): string {
  const signature = q.functionName
    ? `// Target signature: ${q.functionName}(${q.parameters || ''})`
    : `// Implement: ${q.title}`;
  const pySignature = q.functionName
    ? `# Target signature: ${toSnakeCase(q.functionName)}(${toSnakeCase(q.parameters || '')})`
    : `# Implement: ${q.title}`;

  switch (lang) {
    case 'python':
      return `${pySignature}\n# ${q.prompt}\n\n# TODO: implement your solution\ndef solve():\n    pass\n\nif __name__ == "__main__":\n    print(solve())\n`;
    case 'javascript':
      return `// ${q.title}\n${signature}\n\nfunction solve() {\n  // TODO: implement your solution\n}\n\nconsole.log(solve());\n`;
    case 'typescript':
      return `// ${q.title}\n${signature}\n\nfunction solve(): unknown {\n  // TODO: implement your solution\n  return null;\n}\n\nconsole.log(solve());\n`;
    case 'java':
      return `// ${q.title}\n${signature}\nimport java.util.*;\n\nclass Main {\n    public static void main(String[] args) {\n        // TODO: implement your solution and add sample tests\n        System.out.println("TODO: implement ${q.functionName || 'solve'}");\n    }\n}\n`;
    case 'cpp':
      return `// ${q.title}\n${signature}\n#include <iostream>\n#include <vector>\n#include <string>\n#include <unordered_map>\n#include <algorithm>\nusing namespace std;\n\nint main() {\n    // TODO: implement your solution and add sample tests\n    return 0;\n}\n`;
    case 'c':
      return `/* ${q.title} */\n${signature}\n#include <stdio.h>\n#include <stdlib.h>\n#include <string.h>\n\nint main(void) {\n    /* TODO: implement your solution and add sample tests */\n    return 0;\n}\n`;
    case 'go':
      return `// ${q.title}\n${signature}\npackage main\n\nimport "fmt"\n\nfunc main() {\n\t// TODO: implement your solution and add sample tests\n\tfmt.Println("TODO: implement")\n}\n`;
    case 'rust':
      return `// ${q.title}\n${signature}\nfn main() {\n    // TODO: implement your solution and add sample tests\n    println!("TODO: implement");\n}\n`;
    case 'csharp':
      return `// ${q.title}\n${signature}\nusing System;\n\nclass Program {\n    static void Main() {\n        // TODO: implement your solution and add sample tests\n        Console.WriteLine("TODO: implement");\n    }\n}\n`;
    default:
      return `// ${q.title}\n// TODO: implement your solution\n`;
  }
}

export function renderCodingStarter(q: KnowledgeCodingQuestion, langInput?: string): string {
  const lang = normalizeCodingLanguage(langInput || q.fixedLanguage || q.defaultLanguage || 'javascript');
  if (q.starterByLang?.[lang]) return q.starterByLang[lang];
  if (q.fixedLanguage === 'sql' || lang === 'sql') {
    return q.starterByLang?.sql || SQL_STARTER;
  }
  if (q.functionName) {
    const fn = q.functionName;
    const params = q.parameters || '';
    if (lang === 'python') {
      const snakeFn = toSnakeCase(fn);
      const snakeParams = params
        .split(',')
        .map((p) => p.trim())
        .filter(Boolean)
        .map(toSnakeCase)
        .join(', ');
      return `# ${q.title}\n# ${q.prompt}\ndef ${snakeFn}(${snakeParams}):\n    # TODO: implement your solution\n    pass\n\n# Add sample test calls below\n`;
    }
    if (lang === 'javascript') {
      return `// ${q.title}\n// ${q.prompt}\nfunction ${fn}(${params}) {\n  // TODO: implement your solution\n}\n\n// Add sample test calls below\n`;
    }
    if (lang === 'typescript') {
      return `// ${q.title}\n// ${q.prompt}\nfunction ${fn}(${params}) {\n  // TODO: implement your solution\n}\n\n// Add sample test calls below\n`;
    }
  }
  return genericStarter(q, lang);
}
