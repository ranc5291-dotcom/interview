// Curated real-world interview questions — shown one at a time in the live room.

export type QuestionSection =
  | 'system_design'
  | 'sql'
  | 'python'
  | 'c'
  | 'javascript'
  | 'dsa'
  | 'behavioral'
  | 'nodejs'
  | 'react'
  | 'cpp'
  | 'java'
  | 'golang';

export type PlannedQuestionType = 'conceptual' | 'coding' | 'system_design' | 'sql';

export interface TestCase {
  id: string;
  input: string;
  expectedOutput: string;
  description: string;
}

export interface ProblemExample {
  input: string;
  output: string;
  explanation?: string;
}

export interface PlannedQuestion {
  id: string;
  section: QuestionSection;
  type: PlannedQuestionType;
  title: string;
  difficulty?: 'easy' | 'medium' | 'hard';
  prompt: string;
  /** Shown in the question panel (full text for the candidate). */
  displayText: string;
  language?: string;
  starterCode?: string;
  hints?: string[];
  testCases?: TestCase[];
  examples?: ProblemExample[];
  constraints?: string[];
  schema?: string;
}

const SYSTEM_DESIGN: PlannedQuestion[] = [
  {
    id: 'sd-1',
    section: 'system_design',
    type: 'system_design',
    title: 'Design a Distributed URL Shortener (Bitly)',
    difficulty: 'medium',
    prompt: 'Design a scalable URL shortener like bit.ly. Walk me through functional requirements, API endpoints, storage choice, hash collision strategy, and caching.',
    displayText: `Design a global URL shortener service (like bit.ly / TinyURL).

Key Functional Requirements:
• Given a long URL, generate a unique, short 7-character alias.
• When users navigate to the short URL, redirect them (HTTP 301/302) to original long URL.
• High availability and low redirect latency (< 20ms).
• Support 100 Million new URLs created per month, with 10:1 Read-to-Write ratio.

Key Discussion Points:
1. API Design: POST /api/v1/urls, GET /{shortCode}
2. Hash vs Base62 ID Generator (Snowflake vs DB auto-increment vs Pre-generated keys)
3. Database Schema: SQL vs NoSQL (Key-Value) trade-offs
4. Cache layer (Redis with LRU eviction)
5. Preventing hash collisions and handling expired links`,
    constraints: [
      'Traffic: ~100M writes/month (~40 writes/sec), ~400 reads/sec average, 2000 peak reads/sec',
      'Redirect latency < 25ms globally',
      '99.99% Availability',
    ],
    examples: [
      {
        input: 'POST /api/v1/urls { "longUrl": "https://example.com/deep/article/2026/react-patterns" }',
        output: '{ "shortUrl": "https://sho.rt/x7K9p1q", "expiresAt": "2028-10-24" }',
        explanation: 'Returns a 7-character alphanumeric Base62 identifier.',
      },
    ],
    hints: [
      'With Base62 ([a-zA-Z0-9]), 62^7 provides ~3.5 trillion unique URLs.',
      'HTTP 301 is permanent redirect (browser caches, bypassing telemetry). HTTP 302 is temporary redirect (always hits server for click analytics).',
    ],
  },
  {
    id: 'sd-2',
    section: 'system_design',
    type: 'system_design',
    title: 'Design a Distributed API Rate Limiter',
    difficulty: 'medium',
    prompt: 'Design a distributed rate limiter that can handle 50,000 requests per second across multiple API gateway nodes.',
    displayText: `Design a distributed API Rate Limiter for a high-traffic microservices platform.

Requirements:
• Throttle requests by client IP, API Key, or User ID (e.g. max 100 requests / minute).
• Return HTTP 429 Too Many Requests when limits are exceeded, with Retry-After header.
• Low latency overhead (< 2ms added to incoming requests).
• Distributed & thread-safe across a cluster of API gateways.

Key Discussion Points:
1. Algorithm comparison: Token Bucket vs Leaky Bucket vs Fixed Window vs Sliding Window Counter.
2. Storage & Concurrency: Centralized Redis vs local in-memory cache with synchronization.
3. Handling race conditions in Redis: atomic transactions (MULTI/EXEC) vs Lua scripts.
4. Fault tolerance: what happens when the rate-limiter cluster goes down?`,
    constraints: [
      '50,000 requests per second throughput',
      '< 2ms decision latency',
      'Multi-region consistency considerations',
    ],
    hints: [
      'Sliding Window Counter combines low memory with smooth rate limiting.',
      'Use Redis INCR with EXPIRE, or execute a Lua script for atomic check-and-increment.',
    ],
  },
  {
    id: 'sd-3',
    section: 'system_design',
    type: 'system_design',
    title: 'Design a Real-Time Chat System (WhatsApp / Slack)',
    difficulty: 'hard',
    prompt: 'Design a 1:1 and group real-time messaging platform supporting millions of concurrent connected users.',
    displayText: `Design a real-time messaging application supporting 1:1 chat and group channels.

Requirements:
• Low-latency (< 100ms) message delivery between active users.
• Support offline message delivery and push notifications.
• Sent, Delivered, and Read receipts.
• Media attachments (images/voice) and end-to-end encryption considerations.

Discussion Points:
1. Connection Protocol: WebSockets vs Long Polling vs gRPC/HTTP/2.
2. Connection management: WebSocket Gateway servers & Session Manager.
3. Message broker architecture: Kafka vs RabbitMQ vs Redis Pub/Sub.
4. Storage: High-write NoSQL (Cassandra / DynamoDB) vs Relational.
5. Group chat fanout: fanout-on-write vs fanout-on-read.`,
    hints: [
      'Store active WebSocket connections mapped to Gateway IDs in a distributed Key-Value store.',
      'Cassandra is ideal for chat history due to sequential write speed and partition by (chat_id, message_timestamp).',
    ],
  },
];

const SQL: PlannedQuestion[] = [
  {
    id: 'sql-1',
    section: 'sql',
    type: 'sql',
    title: 'Find the Second Highest Salary',
    difficulty: 'medium',
    prompt: 'Write a SQL query to find the second highest distinct salary from the employees table. If there is no second highest salary, return NULL.',
    displayText: `Table: employees
+---------------+---------+
| Column        | Type    |
+---------------+---------+
| id            | int     |
| name          | text    |
| salary        | int     |
| department_id | int     |
| manager_id    | int     |
+---------------+---------+

Problem:
Write a SQL query to report the second highest distinct salary from the employees table.
If there is no second highest salary, the query should report NULL.

Example Expected Result:
+---------------------+
| SecondHighestSalary |
+---------------------+
| 105000              |
+---------------------+`,
    language: 'sql',
    starterCode: `-- Find the second highest distinct salary
-- Table schema: employees(id, name, salary, department_id, manager_id, hire_date)

SELECT MAX(salary) AS SecondHighestSalary
FROM employees
WHERE salary < (SELECT MAX(salary) FROM employees);`,
    schema: `employees(id, name, salary, department_id, manager_id, hire_date)
departments(id, name, location)
customers(id, name, email, country)
orders(id, customer_id, order_date, amount, status)`,
    examples: [
      {
        input: 'employees table with salaries: [110000, 105000, 95000, 80000]',
        output: '105000',
        explanation: 'Highest is 110000, second highest distinct salary is 105000.',
      },
    ],
    hints: [
      'Approach 1: SELECT MAX(salary) WHERE salary < (SELECT MAX(salary) FROM employees);',
      'Approach 2: Use DENSE_RANK() OVER (ORDER BY salary DESC) as ranking and filter where ranking = 2.',
    ],
  },
  {
    id: 'sql-2',
    section: 'sql',
    type: 'sql',
    title: 'Department Top Earners',
    difficulty: 'medium',
    prompt: 'Write a SQL query to find employees who have the highest salary in each of the departments.',
    displayText: `Tables: employees, departments

Problem:
Write a SQL query to find employees who have the highest salary in each department.
Return: DepartmentName, EmployeeName, Salary.
Order the output by DepartmentName.

Table Schemas:
• employees: (id, name, salary, department_id, manager_id)
• departments: (id, name, location)`,
    language: 'sql',
    starterCode: `-- Find the highest paid employee in each department
SELECT 
    d.name AS Department,
    e.name AS Employee,
    e.salary AS Salary
FROM employees e
JOIN departments d ON e.department_id = d.id
WHERE (e.department_id, e.salary) IN (
    SELECT department_id, MAX(salary)
    FROM employees
    GROUP BY department_id
)
ORDER BY d.name;`,
    schema: 'employees, departments',
    hints: [
      'Group by department_id to find MAX(salary) per department, then JOIN back to employees and departments.',
    ],
  },
  {
    id: 'sql-3',
    section: 'sql',
    type: 'sql',
    title: 'Customers with Total Spending and Order Counts',
    difficulty: 'easy',
    prompt: 'Write a SQL query to list all customers with their total amount spent and total number of completed orders.',
    displayText: `Tables: customers, orders

Problem:
Write a query to display:
CustomerName, TotalSpent, OrderCount
Include customers who have 0 orders (displaying 0 for total spent and count).
Sort by TotalSpent in descending order.

Tables:
• customers(id, name, email, country)
• orders(id, customer_id, order_date, amount, status)`,
    language: 'sql',
    starterCode: `-- Return CustomerName, TotalSpent, OrderCount
SELECT 
    c.name AS CustomerName,
    COALESCE(SUM(CASE WHEN o.status = 'completed' THEN o.amount ELSE 0 END), 0) AS TotalSpent,
    COUNT(CASE WHEN o.status = 'completed' THEN o.id END) AS OrderCount
FROM customers c
LEFT JOIN orders o ON c.id = o.customer_id
GROUP BY c.id, c.name
ORDER BY TotalSpent DESC;`,
    schema: 'customers, orders',
    hints: [
      'Use a LEFT JOIN from customers to orders so customers without orders are preserved.',
      'Use COALESCE(SUM(...), 0) to prevent NULL in the output.',
    ],
  },
];

const PYTHON: PlannedQuestion[] = [
  {
    id: 'py-1',
    section: 'python',
    type: 'coding',
    title: 'Two Sum Problem',
    difficulty: 'easy',
    prompt: 'Given an array of integers nums and an integer target, return indices of the two numbers such that they add up to target in O(N) time.',
    displayText: `Given an array of integers nums and an integer target, return indices of the two numbers such that they add up to target.

Constraints:
• Each input has exactly one solution.
• You may not use the same element twice.
• Return the indices in any order.
• Must run in O(N) time complexity.

Example 1:
Input: nums = [2, 7, 11, 15], target = 9
Output: [0, 1]
Explanation: nums[0] + nums[1] == 2 + 7 == 9.

Example 2:
Input: nums = [3, 2, 4], target = 6
Output: [1, 2]`,
    language: 'python',
    starterCode: `from typing import List

def two_sum(nums: List[int], target: int) -> List[int]:
    # Store seen numbers: { number: index }
    seen = {}
    for i, num in enumerate(nums):
        complement = target - num
        if complement in seen:
            return [seen[complement], i]
        seen[num] = i
    return []

# Test execution
print("Test 1:", two_sum([2, 7, 11, 15], 9))  # Expected: [0, 1]
print("Test 2:", two_sum([3, 2, 4], 6))       # Expected: [1, 2]
print("Test 3:", two_sum([3, 3], 6))          # Expected: [0, 1]
`,
    constraints: ['2 <= nums.length <= 10^4', '-10^9 <= nums[i] <= 10^9', 'O(N) Time, O(N) Space'],
    examples: [
      { input: 'nums = [2, 7, 11, 15], target = 9', output: '[0, 1]' },
      { input: 'nums = [3, 2, 4], target = 6', output: '[1, 2]' },
    ],
    hints: [
      'Use a hash map (dict in Python) to check if target - current_value has already been visited in O(1) time.',
    ],
  },
  {
    id: 'py-2',
    section: 'python',
    type: 'coding',
    title: 'Valid Parentheses & Brackets',
    difficulty: 'easy',
    prompt: 'Given a string containing just the characters "(", ")", "{", "}", "[" and "]", determine if the input string is valid using a stack.',
    displayText: `Given a string s containing just the characters '(', ')', '{', '}', '[' and ']', determine if the input string is valid.

An input string is valid if:
1. Open brackets must be closed by the same type of brackets.
2. Open brackets must be closed in the correct order.
3. Every close bracket has a corresponding open bracket of the same type.

Example 1: s = "()" -> True
Example 2: s = "()[]{}" -> True
Example 3: s = "(]" -> False
Example 4: s = "([)]" -> False`,
    language: 'python',
    starterCode: `def is_valid(s: str) -> bool:
    stack = []
    mapping = {")": "(", "}": "{", "]": "["}
    
    for char in s:
        if char in mapping:
            top = stack.pop() if stack else '#'
            if mapping[char] != top:
                return False
        else:
            stack.append(char)
            
    return not stack

# Test execution
print('Test 1 ("()[]{}"):', is_valid("()[]{}"))  # True
print('Test 2 ("(]"):', is_valid("(]"))          # False
print('Test 3 ("{[]}"):', is_valid("{[]}"))      # True
`,
    constraints: ['1 <= s.length <= 10^4', 's consists of parentheses only: ()[]{}'],
    examples: [
      { input: 's = "()[]{}"', output: 'True' },
      { input: 's = "([)]"', output: 'False' },
    ],
  },
  {
    id: 'py-3',
    section: 'python',
    type: 'coding',
    title: 'Custom LRU Cache Class',
    difficulty: 'medium',
    prompt: 'Implement a Least Recently Used (LRU) Cache in Python supporting get(key) and put(key, value) in O(1) time complexity.',
    displayText: `Design a data structure that follows the constraints of a Least Recently Used (LRU) Cache.

Implement the LRUCache class:
• LRUCache(int capacity) Initialize the LRU cache with positive size capacity.
• int get(int key) Return the value of the key if it exists, otherwise return -1.
• void put(int key, int value) Update the value of key if key exists. Otherwise, add key-value pair to the cache. If keys exceed capacity, evict least recently used key.

Both get and put must run in O(1) average time complexity.`,
    language: 'python',
    starterCode: `from collections import OrderedDict

class LRUCache:
    def __init__(self, capacity: int):
        self.capacity = capacity
        self.cache = OrderedDict()

    def get(self, key: int) -> int:
        if key not in self.cache:
            return -1
        # Move key to the end to signify recent access
        self.cache.move_to_end(key)
        return self.cache[key]

    def put(self, key: int, value: int) -> None:
        if key in self.cache:
            self.cache.move_to_end(key)
        self.cache[key] = value
        if len(self.cache) > self.capacity:
            # Pop least recently used item (first item)
            self.cache.popitem(last=False)

# Test execution
lru = LRUCache(2)
lru.put(1, 1)
lru.put(2, 2)
print("get(1):", lru.get(1))  # returns 1
lru.put(3, 3)                # evicts key 2
print("get(2):", lru.get(2))  # returns -1 (not found)
`,
  },
];

const C_LANG: PlannedQuestion[] = [
  {
    id: 'c-1',
    section: 'c',
    type: 'coding',
    title: 'In-Place String Reversal with Pointers',
    difficulty: 'easy',
    prompt: 'Write a C function to reverse a null-terminated string in-place using two pointers.',
    displayText: `Write a C function to reverse a null-terminated string in-place without allocating a new buffer.

Function Signature:
void reverse_string(char *str);

Requirements:
• Modify the string in-place using pointer arithmetic.
• Do not use heap allocation (malloc/calloc).
• Must handle NULL pointers and empty strings safely.
• Time Complexity: O(N), Space Complexity: O(1).`,
    language: 'c',
    starterCode: `#include <stdio.h>
#include <string.h>

void reverse_string(char *str) {
    if (str == NULL || *str == '\\0') return;
    
    char *left = str;
    char *right = str + strlen(str) - 1;
    
    while (left < right) {
        char temp = *left;
        *left = *right;
        *right = temp;
        left++;
        right--;
    }
}

int main(void) {
    char s1[] = "Hello World";
    char s2[] = "DataStructures";
    
    printf("Original: %s\\n", s1);
    reverse_string(s1);
    printf("Reversed: %s\\n\\n", s1);
    
    printf("Original: %s\\n", s2);
    reverse_string(s2);
    printf("Reversed: %s\\n", s2);
    
    return 0;
}`,
    constraints: ['O(N) Time, O(1) Auxiliary Space', 'Pointers only, no dynamic memory'],
    examples: [
      { input: '"Hello World"', output: '"dlroW olleH"' },
    ],
  },
  {
    id: 'c-2',
    section: 'c',
    type: 'coding',
    title: 'Dynamic Array with Realloc',
    difficulty: 'medium',
    prompt: 'Implement a dynamically resizable integer array structure in C with push and free functions.',
    displayText: `Implement a dynamic array (vector) in C that grows automatically when full.

Define a struct DynamicArray:
• int *data;
• size_t size;
• size_t capacity;

Implement:
1. void da_init(DynamicArray *da, size_t initial_cap);
2. void da_push(DynamicArray *da, int val);
3. void da_free(DynamicArray *da);

Growth Strategy: When size == capacity, double the capacity using realloc.`,
    language: 'c',
    starterCode: `#include <stdio.h>
#include <stdlib.h>

typedef struct {
    int *data;
    size_t size;
    size_t capacity;
} DynamicArray;

void da_init(DynamicArray *da, size_t initial_cap) {
    da->size = 0;
    da->capacity = initial_cap > 0 ? initial_cap : 4;
    da->data = (int *)malloc(da->capacity * sizeof(int));
}

void da_push(DynamicArray *da, int val) {
    if (da->size >= da->capacity) {
        da->capacity *= 2;
        da->data = (int *)realloc(da->data, da->capacity * sizeof(int));
    }
    da->data[da->size++] = val;
}

void da_free(DynamicArray *da) {
    free(da->data);
    da->data = NULL;
    da->size = 0;
    da->capacity = 0;
}

int main(void) {
    DynamicArray arr;
    da_init(&arr, 2);
    
    for (int i = 1; i <= 8; i++) {
        da_push(&arr, i * 10);
    }
    
    printf("Dynamic Array (size: %zu, cap: %zu):\\n", arr.size, arr.capacity);
    for (size_t i = 0; i < arr.size; i++) {
        printf("%d ", arr.data[i]);
    }
    printf("\\n");
    
    da_free(&arr);
    printf("Freed memory successfully.\\n");
    return 0;
}`,
  },
];

const DSA: PlannedQuestion[] = [
  {
    id: 'dsa-1',
    section: 'dsa',
    type: 'coding',
    title: 'Binary Search in Sorted Array',
    difficulty: 'easy',
    prompt: 'Given an array of integers nums which is sorted in ascending order, and an integer target, write a function to search target in nums in O(log N) time.',
    displayText: `Given an array of integers nums which is sorted in ascending order, and an integer target, write a function to search target in nums.
If target exists, return its index. Otherwise, return -1.

You must write an algorithm with O(log n) runtime complexity.

Example 1:
Input: nums = [-1,0,3,5,9,12], target = 9
Output: 4
Explanation: 9 exists in nums and its index is 4.

Example 2:
Input: nums = [-1,0,3,5,9,12], target = 2
Output: -1`,
    language: 'javascript',
    starterCode: `function search(nums, target) {
  let left = 0;
  let right = nums.length - 1;
  
  while (left <= right) {
    const mid = Math.floor((left + right) / 2);
    if (nums[mid] === target) return mid;
    if (nums[mid] < target) left = mid + 1;
    else right = mid - 1;
  }
  
  return -1;
}

// Tests
console.log("Search 9 in [-1,0,3,5,9,12]:", search([-1,0,3,5,9,12], 9)); // 4
console.log("Search 2 in [-1,0,3,5,9,12]:", search([-1,0,3,5,9,12], 2)); // -1
`,
    constraints: ['1 <= nums.length <= 10^4', 'nums is sorted in ascending order', 'O(log N) Time'],
  },
  {
    id: 'dsa-2',
    section: 'dsa',
    type: 'coding',
    title: 'Merge Intervals',
    difficulty: 'medium',
    prompt: 'Given an array of intervals where intervals[i] = [starti, endi], merge all overlapping intervals and return an array of the non-overlapping intervals.',
    displayText: `Given an array of intervals where intervals[i] = [start, end], merge all overlapping intervals.
Return an array of the non-overlapping intervals that cover all the intervals in the input.

Example 1:
Input: intervals = [[1,3],[2,6],[8,10],[15,18]]
Output: [[1,6],[8,10],[15,18]]
Explanation: Since intervals [1,3] and [2,6] overlap, merge them into [1,6].

Example 2:
Input: intervals = [[1,4],[4,5]]
Output: [[1,5]]`,
    language: 'javascript',
    starterCode: `function merge(intervals) {
  if (intervals.length <= 1) return intervals;
  
  // Sort intervals by start time
  intervals.sort((a, b) => a[0] - b[0]);
  
  const merged = [intervals[0]];
  
  for (let i = 1; i < intervals.length; i++) {
    const current = intervals[i];
    const last = merged[merged.length - 1];
    
    if (current[0] <= last[1]) {
      // Overlap: update end time
      last[1] = Math.max(last[1], current[1]);
    } else {
      merged.push(current);
    }
  }
  
  return merged;
}

console.log("Merged:", JSON.stringify(merge([[1,3],[2,6],[8,10],[15,18]])));
`,
  },
];

const BEHAVIORAL: PlannedQuestion[] = [
  {
    id: 'beh-1',
    section: 'behavioral',
    type: 'conceptual',
    title: 'Handling Technical Disagreement',
    prompt: 'Tell me about a time when you had a technical disagreement with a team member or lead. How did you handle it and what was the outcome?',
    displayText: `Behavioral Competency: Conflict Resolution & Collaboration (STAR Method)

Question:
Describe a situation where you had a significant disagreement regarding a technical architecture or implementation approach with a coworker or lead.

Structure your response using the STAR framework:
• Situation: The project context and the specific disagreement.
• Task: What you needed to achieve together.
• Action: How you communicated, tested assumptions, or used data/proof-of-concepts to resolve it.
• Result: The outcome, what was decided, and what you learned.`,
  },
  {
    id: 'beh-2',
    section: 'behavioral',
    type: 'conceptual',
    title: 'Production Incident & High-Pressure Delivery',
    prompt: 'Tell me about a high-severity production bug or incident you encountered. How did you triage, resolve, and prevent it?',
    displayText: `Behavioral Competency: Ownership & Problem Solving

Question:
Tell me about a critical production issue, outage, or tight delivery deadline you faced.

Discuss:
1. Immediate root-cause analysis and stabilization.
2. Cross-team communication and stakeholder management.
3. Long-term post-mortem and preventive mechanisms implemented.`,
  },
];

const REACT_QUESTIONS: PlannedQuestion[] = [
  {
    id: 'react-1',
    section: 'react',
    type: 'coding',
    title: 'Custom useDebounce Hook',
    difficulty: 'easy',
    prompt: 'Implement a custom useDebounce hook in React/JavaScript that delays updating a value until after a specified delay has passed.',
    displayText: `Write a custom React hook called useDebounce(value, delay).

It takes a value and delay (in ms) and returns a debounced version of that value that only updates after the delay duration without new changes.

Explain cleanup in useEffect to avoid stale state.`,
    language: 'javascript',
    starterCode: `// Implement a custom useDebounce(value, delay) hook
function useDebounce(value, delay = 500) {
  // TODO: Store debounced value in state and update it after 'delay' ms
  // TODO: Clean up the timer on value/delay change to avoid stale updates
}
`,
  },
];

const NODEJS_QUESTIONS: PlannedQuestion[] = [
  {
    id: 'node-1',
    section: 'nodejs',
    type: 'coding',
    title: 'Async Promise Pool with Concurrency Limit',
    difficulty: 'medium',
    prompt: 'Implement an asynchronous task runner in Node.js that runs tasks with a maximum concurrency limit.',
    displayText: `Write an async function promisePool(tasks, limit) that runs an array of async functions with a maximum concurrency limit.

Requirements:
• At any moment, at most 'limit' tasks should be actively running.
• As soon as one task completes, the next queued task should begin.
• Return a promise resolving with all results in original task order.`,
    language: 'javascript',
    starterCode: `// Implement an async task runner with max concurrency 'limit'
async function promisePool(tasks, limit) {
  // TODO: Execute at most 'limit' async tasks concurrently
  // TODO: Return all results in the original task order
}

// Test harness
const mockTask = (id, ms) => () => new Promise(r => setTimeout(() => {
  console.log('Finished task', id);
  r(id);
}, ms));

promisePool([mockTask(1, 100), mockTask(2, 50), mockTask(3, 80), mockTask(4, 20)], 2)
  .then(res => console.log('All completed in order:', res));
`,
  },
];

const SECTION_POOL: Record<QuestionSection, PlannedQuestion[]> = {
  system_design: SYSTEM_DESIGN,
  sql: SQL,
  python: PYTHON,
  c: C_LANG,
  javascript: DSA,
  dsa: DSA,
  behavioral: BEHAVIORAL,
  nodejs: NODEJS_QUESTIONS,
  react: REACT_QUESTIONS,
  cpp: C_LANG,
  java: DSA,
  golang: DSA,
};

export function topicToSections(topic: string, mode: string): QuestionSection[] {
  const t = topic.toLowerCase();
  const sections: QuestionSection[] = [];

  if (t.includes('system design') || mode === 'system_design') sections.push('system_design');
  if (t.includes('sql') || t.includes('dbms') || t.includes('database') || mode === 'sql') sections.push('sql');
  if (t.includes('python')) sections.push('python');
  if (t.includes('c++') || t.includes('cpp')) sections.push('cpp');
  if (t === 'c' || t.includes(' c ') || t.startsWith('c ') || t.includes('c/c++')) sections.push('c');
  if (t.includes('java') && !t.includes('script')) sections.push('java');
  if (t.includes('go') && /\b(go|golang)\b/.test(t)) sections.push('golang');
  if (t.includes('react') || t.includes('frontend')) sections.push('react');
  if (t.includes('node') || t.includes('backend')) sections.push('nodejs');
  if (t.includes('dsa') || mode === 'dsa' || mode === 'tech_dsa' || mode === 'coding_only') sections.push('dsa');
  if (mode === 'hr' || mode === 'behavioral') sections.push('behavioral');

  if (sections.length === 0) {
    if (t.includes('full stack')) {
      sections.push('react', 'nodejs', 'sql');
    } else {
      sections.push('dsa', 'system_design');
    }
  }

  return sections;
}

export function buildQuestionPlan(options: {
  topic: string;
  mode: string;
  difficulty: string;
  focusSections?: QuestionSection[];
  programmingLanguage?: string;
  maxQuestions?: number;
}): PlannedQuestion[] {
  const sections =
    options.focusSections && options.focusSections.length > 0
      ? options.focusSections
      : topicToSections(options.topic, options.mode);

  const maxQ = options.maxQuestions ?? Math.max(3, Math.min(8, sections.length * 2));
  const plan: PlannedQuestion[] = [];

  for (const section of sections) {
    const pool = SECTION_POOL[section] ?? [];
    for (const q of pool) {
      if (plan.length >= maxQ) break;
      plan.push(q);
    }
    if (plan.length >= maxQ) break;
  }

  if (plan.length === 0) {
    plan.push(...DSA.slice(0, 3));
  }

  // Prefer configured language for coding slots when it matches
  const lang = options.programmingLanguage?.toLowerCase();
  if (lang === 'python' && !sections.includes('python')) {
    plan.unshift(PYTHON[0]);
  } else if (lang === 'sql' && !sections.includes('sql')) {
    plan.unshift(SQL[0]);
  } else if ((lang === 'c' || lang === 'cpp') && !sections.includes('c') && !sections.includes('cpp')) {
    plan.unshift(C_LANG[0]);
  }

  return plan.slice(0, maxQ);
}

export function getStarterTemplateForLanguage(question: PlannedQuestion, lang: string): string {
  const normalized = lang.toLowerCase();
  if (question.type === 'sql' || normalized === 'sql') {
    return question.starterCode || `-- Write your SQL query for: ${question.title}\n\nSELECT * FROM employees LIMIT 5;\n`;
  }
  if (question.starterCode && question.language?.toLowerCase() === normalized) {
    return question.starterCode;
  }

  const title = question.title;
  switch (normalized) {
    case 'python':
      return `# ${title}\n# Write your solution below\n\ndef solve():\n    # TODO: Implement your solution\n    pass\n\nif __name__ == "__main__":\n    print(solve())\n`;
    case 'cpp':
      return `// ${title}\n#include <iostream>\n#include <vector>\n#include <string>\nusing namespace std;\n\nint main() {\n    // TODO: Implement your solution\n    return 0;\n}\n`;
    case 'c':
      return `// ${title}\n#include <stdio.h>\n#include <stdlib.h>\n#include <string.h>\n\nint main(void) {\n    // TODO: Implement your solution\n    return 0;\n}\n`;
    case 'java':
      return `// ${title}\nimport java.util.*;\n\nclass Main {\n    public static void main(String[] args) {\n        // TODO: Implement your solution\n    }\n}\n`;
    case 'typescript':
      return `// ${title}\nfunction solve(): void {\n  // TODO: Implement your solution\n}\n\nsolve();\n`;
    case 'go':
      return `// ${title}\npackage main\n\nimport "fmt"\n\nfunc main() {\n\t// TODO: Implement your solution\n\tfmt.Println("Ready")\n}\n`;
    case 'rust':
      return `// ${title}\nfn main() {\n    // TODO: Implement your solution\n    println!("Ready");\n}\n`;
    case 'csharp':
      return `// ${title}\nusing System;\n\nclass Program {\n    static void Main() {\n        // TODO: Implement your solution\n    }\n}\n`;
    default:
      return `// ${title}\nfunction solve() {\n  // TODO: Implement your solution\n}\n\nconsole.log(solve());\n`;
  }
}

export function getActiveQuestion(
  plan: PlannedQuestion[],
  index: number
): PlannedQuestion | null {
  if (!plan || !plan.length || index < 0 || index >= plan.length) return null;
  return plan[index];
}
