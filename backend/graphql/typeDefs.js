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
    DAILY_WORK_SEEN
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
    avatarId: String!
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
    description: String!
    workDate: DateTime!
    createdBy: User!
    adminSeen: Boolean!
    adminSeenAt: DateTime
    createdAt: DateTime!
    updatedAt: DateTime!
  }

  enum LinkedEntityType {
    TASK
    DAILY_WORK
  }

  type TaskSummary {
    id: ID!
    title: String!
    status: TaskStatus!
  }

  type LinkedWorkItem {
    id: ID!
    entityType: LinkedEntityType!
    title: String!
    status: TaskStatus
    date: DateTime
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
    isFloating: Boolean
    floatingX: Float
    floatingY: Float
    floatingZIndex: Int
    isMinimized: Boolean
    linkedTasks: [TaskSummary!]!
    linkedEntities: [LinkedWorkItem!]!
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

  type AdminDailySummary {
    date: String!
    todayTasksSubmitted: Int!
    todayDailyWorkSubmitted: Int!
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
    description: String!
    workDate: DateTime!
}

  input LinkedWorkItemInput {
    entityType: LinkedEntityType!
    entityId: ID!
  }

  input CreateNoteInput {
    title: String
    content: String
    color: String
    isPinned: Boolean
    labels: [String!]
    taskIds: [ID!]
    linkedItems: [LinkedWorkItemInput!]
  }

  input UpdateNoteInput {
    title: String
    content: String
    color: String
    isPinned: Boolean
    isArchived: Boolean
    labels: [String!]
    taskIds: [ID!]
    linkedItems: [LinkedWorkItemInput!]
  }

  input UpdateFloatingNoteStateInput {
    isFloating: Boolean
    floatingX: Float
    floatingY: Float
    floatingZIndex: Int
    isMinimized: Boolean
  }

  # ==========================================
  # Queries
  # ==========================================
  type Query {
    me: User
    users: [User!]!
    employees(status: EmployeeStatus): [User!]!
    tasks(status: TaskStatus, assignedTo: ID): [Task!]!
    task(taskId: ID!): Task!
    searchTasks(search: String!): [TaskSummary!]!
    searchWorkItems(search: String!): [LinkedWorkItem!]!
    getNotesByTask(taskId: ID!): [Note!]!
    getNotesByEntity(entityType: LinkedEntityType!, entityId: ID!): [Note!]!
    getTasksByNote(noteId: ID!): [TaskSummary!]!
    getEntitiesByNote(noteId: ID!): [LinkedWorkItem!]!
    searchNotes(search: String): [Note!]!
    dailyWorkEntries(
      userId: ID
      workDate: DateTime
    ): [DailyWorkEntry!]!
    dailyWorkReport(
      workDate: DateTime!
      userId: ID
    ): [DailyWorkEntry!]!
    adminDailySummary(date: String, timeZone: String): AdminDailySummary!
    notes(search: String, label: String): [Note!]!
    archivedNotes(search: String, label: String): [Note!]!
    floatingNotes: [Note!]!
  }

  # ==========================================
  # Mutations
  # ==========================================
  type Mutation {
    login(email: String!, password: String!): AuthPayload!
    updateMyAvatar(avatarId: String!): User!
    createEmployee(input: CreateEmployeeInput!): User!
    setEmployeeStatus(employeeId: ID!, status: EmployeeStatus!): User!
    deactivateEmployee(employeeId: ID!): User!
    reactivateEmployee(employeeId: ID!): User!
    deleteEmployee(employeeId: ID!): Boolean!
    createTask(input: CreateTaskInput!): Task!
    updateTaskStatus(taskId: ID!, status: TaskStatus!): Task!
    deleteTask(taskId: ID!): Boolean!
    createDailyWorkEntry(input: CreateDailyWorkEntryInput!): DailyWorkEntry!
    markDailyWorkAsSeen(id: ID!): DailyWorkEntry!
    deleteDailyWorkEntry(id: ID!): Boolean!
    createNote(input: CreateNoteInput!): Note!
    updateNote(noteId: ID!, input: UpdateNoteInput!): Note!
    deleteNote(noteId: ID!): Boolean!
    togglePinNote(noteId: ID!): Note!
    archiveNote(noteId: ID!): Note!
    restoreNote(noteId: ID!): Note!
    updateFloatingNoteState(
      noteId: ID!
      input: UpdateFloatingNoteStateInput!
    ): Note!
    linkNoteToTask(noteId: ID!, taskId: ID!): Boolean!
    unlinkNoteFromTask(noteId: ID!, taskId: ID!): Boolean!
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
