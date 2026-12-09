const { gql } = require("graphql-tag");

const typeDefs = gql`
  # ==========================================
  # Custom Scalars
  # ==========================================
  scalar DateTime

  # ==========================================
  # Enums
  # ==========================================
  enum UserRole {
    ADMIN
    END_USER
  }

  enum UserStatus {
    ACTIVE
    INACTIVE
  }

  enum EmployeeStatus {
    ACTIVE
    INACTIVE
  }

  enum TaskStatus {
    PENDING
    IN_PROGRESS
    COMPLETED
    ON_HOLD
  }

  enum TaskPriority {
    LOW
    MEDIUM
    HIGH
  }

  enum ActivityEventType {
    EMPLOYEE_CREATED
    EMPLOYEE_DEACTIVATED
    EMPLOYEE_REACTIVATED
    EMPLOYEE_DELETED
    TASK_CREATED
    TASK_STATUS_UPDATED
    DAILY_WORK_CREATED
  }

  # =========================
  # AUTHENTICATION TYPE
  # =========================

  type AuthPayload {
    token: String!
    user: User!
  }

  # ==========================================
  # Object Types
  # ==========================================
  type User {
    id: ID!
    name: String!
    email: String!
    role: UserRole!
    status: UserStatus!
    createdBy: User
    createdAt: DateTime!
    updatedAt: DateTime!
  }

  type Task {
    id: ID!
    title: String!
    description: String!
    createdBy: User!
    assignedTo: User!
    status: TaskStatus!
    priority: TaskPriority!
    deadline: DateTime
    createdAt: DateTime!
    updatedAt: DateTime!
  }

  type DailyWorkEntry {
    id: ID!
    user: User!
    task: Task
    description: String!
    workDate: DateTime!
    createdBy: User!
    createdAt: DateTime!
    updatedAt: DateTime!
  }

  type Note {
    id: ID!
    userId: ID!
    title: String
    content: String
    color: String
    isPinned: Boolean
    isArchived: Boolean
    labels: [String]
    createdAt: String
    updatedAt: String
  }

  type ActivityEvent {
    type: ActivityEventType!
    message: String!
    timestamp: DateTime!
    user: User
    task: Task
    dailyWorkEntry: DailyWorkEntry
  }

  # ==========================================
  # Input Types
  # ==========================================
  input CreateEmployeeInput {
    name: String!
    email: String!
    password: String!
  }

  input CreateTaskInput {
    title: String!
    description: String!
    assignedTo: ID
    priority: TaskPriority
    deadline: DateTime
  }

  input CreateDailyWorkEntryInput {
    userId: ID
    taskId: ID
    description: String!
    workDate: DateTime!
}

  input CreateNoteInput {
    title: String
    content: String
    color: String
    isPinned: Boolean
    labels: [String!]
  }

  input UpdateNoteInput {
    title: String
    content: String
    color: String
    isPinned: Boolean
    isArchived: Boolean
    labels: [String!]
  }

  # ==========================================
  # Queries
  # ==========================================
  type Query {
    me: User
    users: [User!]!
    employees(status: EmployeeStatus): [User!]!
    tasks(status: TaskStatus, assignedTo: ID): [Task!]!
    dailyWorkEntries(
      userId: ID
      taskId: ID
      workDate: DateTime
    ): [DailyWorkEntry!]!
    dailyWorkReport(
      workDate: DateTime!
      userId: ID
      taskId: ID
    ): [DailyWorkEntry!]!
    notes(search: String, label: String): [Note!]!
    archivedNotes(search: String, label: String): [Note!]!
  }

  # ==========================================
  # Mutations
  # ==========================================
  type Mutation {
    login(email: String!, password: String!): AuthPayload!
    createEmployee(input: CreateEmployeeInput!): User!
    setEmployeeStatus(employeeId: ID!, status: EmployeeStatus!): User!
    deactivateEmployee(employeeId: ID!): User!
    reactivateEmployee(employeeId: ID!): User!
    deleteEmployee(employeeId: ID!): Boolean!
    createTask(input: CreateTaskInput!): Task!
    updateTaskStatus(taskId: ID!, status: TaskStatus!): Task!
    deleteTask(taskId: ID!): Boolean!
    createDailyWorkEntry(input: CreateDailyWorkEntryInput!): DailyWorkEntry!
    deleteDailyWorkEntry(id: ID!): Boolean!
    createNote(input: CreateNoteInput!): Note!
    updateNote(noteId: ID!, input: UpdateNoteInput!): Note!
    deleteNote(noteId: ID!): Boolean!
    togglePinNote(noteId: ID!): Note!
    archiveNote(noteId: ID!): Note!
    restoreNote(noteId: ID!): Note!
  }

  # ==========================================
  # Subscriptions
  # ==========================================
  type Subscription {
    activityUpdated: ActivityEvent!
    dailyWorkEntryCreated: DailyWorkEntry!
    taskCreated: Task!
    taskStatusUpdated: Task!
  }
`;

module.exports = typeDefs;
