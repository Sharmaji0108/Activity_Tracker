import { gql } from "@apollo/client";

export const ME_QUERY = gql`
  query Me {
    me {
      id
      name
      email
      role
      status
      avatarId
      createdAt
      updatedAt
    }
  }
`;

export const USERS_QUERY = gql`
  query Users {
    users {
      id
      name
      email
      role
      status
      avatarId
      createdAt
    }
  }
`;

export const EMPLOYEES_QUERY = gql`
  query Employees($status: EmployeeStatus) {
    employees(status: $status) {
      id
      name
      email
      role
      status
      avatarId
      createdAt
    }
  }
`;

export const TASKS_QUERY = gql`
  query Tasks($status: TaskStatus, $assignedTo: ID) {
    tasks(status: $status, assignedTo: $assignedTo) {
      id
      title
      description
      status
      priority
      deadline
      createdAt
      updatedAt
      createdBy {
        id
        name
        avatarId
      }
      assignedTo {
        id
        name
        email
        avatarId
      }
    }
  }
`;

export const DAILY_WORK_ENTRIES_QUERY = gql`
  query DailyWorkEntries($userId: ID, $workDate: DateTime) {
    dailyWorkEntries(userId: $userId, workDate: $workDate) {
      id
      description
      workDate
      adminSeen
      adminSeenAt
      createdAt
      updatedAt
      user {
        id
        name
        email
        avatarId
      }
      createdBy {
        id
        name
        avatarId
      }
    }
  }
`;

export const DAILY_WORK_REPORT_QUERY = gql`
  query DailyWorkReport($workDate: DateTime!, $userId: ID) {
    dailyWorkReport(workDate: $workDate, userId: $userId) {
      id
      description
      workDate
      adminSeen
      adminSeenAt
      createdAt
      updatedAt
      user {
        id
        name
        email
        avatarId
      }
      createdBy {
        id
        name
        avatarId
      }
    }
  }
`;

export const ADMIN_DAILY_SUMMARY_QUERY = gql`
  query AdminDailySummary($date: String, $timeZone: String) {
    adminDailySummary(date: $date, timeZone: $timeZone) {
      date
      todayTasksSubmitted
      todayDailyWorkSubmitted
    }
  }
`;

export const NOTES_QUERY = gql`
  query Notes($search: String, $label: String) {
    notes(search: $search, label: $label) {
      id
      userId
      title
      content
      color
      isPinned
      isArchived
      labels
      isFloating
      floatingX
      floatingY
      floatingZIndex
      isMinimized
      linkedTasks {
        id
        title
        status
      }
      linkedEntities {
        id
        entityType
        title
        status
        date
      }
      createdAt
      updatedAt
    }
  }
`;

export const ARCHIVED_NOTES_QUERY = gql`
  query ArchivedNotes($search: String, $label: String) {
    archivedNotes(search: $search, label: $label) {
      id
      userId
      title
      content
      color
      isPinned
      isArchived
      labels
      isFloating
      floatingX
      floatingY
      floatingZIndex
      isMinimized
      linkedTasks {
        id
        title
        status
      }
      linkedEntities {
        id
        entityType
        title
        status
        date
      }
      createdAt
      updatedAt
    }
  }
`;

export const FLOATING_NOTES_QUERY = gql`
  query FloatingNotes {
    floatingNotes {
      id
      userId
      title
      content
      color
      isPinned
      isArchived
      labels
      isFloating
      floatingX
      floatingY
      floatingZIndex
      isMinimized
      linkedTasks {
        id
        title
        status
      }
      linkedEntities {
        id
        entityType
        title
        status
        date
      }
      createdAt
      updatedAt
    }
  }
`;

export const TASK_DETAILS_QUERY = gql`
  query TaskDetails($taskId: ID!) {
    task(taskId: $taskId) {
      id
      title
      description
      status
      priority
      deadline
      createdAt
      updatedAt
      createdBy {
        id
        name
        email
        avatarId
      }
      assignedTo {
        id
        name
        email
        avatarId
      }
    }
  }
`;

export const SEARCH_TASKS_QUERY = gql`
  query SearchTasks($search: String!) {
    searchTasks(search: $search) {
      id
      title
      status
    }
  }
`;

export const SEARCH_WORK_ITEMS_QUERY = gql`
  query SearchWorkItems($search: String!) {
    searchWorkItems(search: $search) {
      id
      entityType
      title
      status
      date
    }
  }
`;

export const GET_NOTES_BY_TASK_QUERY = gql`
  query GetNotesByTask($taskId: ID!) {
    getNotesByTask(taskId: $taskId) {
      id
      userId
      title
      content
      color
      isPinned
      isArchived
      labels
      linkedTasks {
        id
        title
        status
      }
      linkedEntities {
        id
        entityType
        title
        status
        date
      }
      createdAt
      updatedAt
    }
  }
`;

export const GET_TASKS_BY_NOTE_QUERY = gql`
  query GetTasksByNote($noteId: ID!) {
    getTasksByNote(noteId: $noteId) {
      id
      title
      status
    }
  }
`;

export const GET_ENTITIES_BY_NOTE_QUERY = gql`
  query GetEntitiesByNote($noteId: ID!) {
    getEntitiesByNote(noteId: $noteId) {
      id
      entityType
      title
      status
      date
    }
  }
`;

export const SEARCH_NOTES_QUERY = gql`
  query SearchNotes($search: String) {
    searchNotes(search: $search) {
      id
      userId
      title
      content
      color
      isPinned
      isArchived
      labels
      linkedTasks {
        id
        title
        status
      }
      linkedEntities {
        id
        entityType
        title
        status
        date
      }
      createdAt
      updatedAt
    }
  }
`;

export const GET_NOTES_BY_ENTITY_QUERY = gql`
  query GetNotesByEntity($entityType: LinkedEntityType!, $entityId: ID!) {
    getNotesByEntity(entityType: $entityType, entityId: $entityId) {
      id
      userId
      title
      content
      color
      isPinned
      isArchived
      labels
      linkedTasks {
        id
        title
        status
      }
      linkedEntities {
        id
        entityType
        title
        status
        date
      }
      createdAt
      updatedAt
    }
  }
`;
