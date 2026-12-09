import { gql } from "@apollo/client";

export const ME_QUERY = gql`
  query Me {
    me {
      id
      name
      email
      role
      status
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
      }
      assignedTo {
        id
        name
        email
      }
    }
  }
`;

export const DAILY_WORK_ENTRIES_QUERY = gql`
  query DailyWorkEntries($userId: ID, $taskId: ID, $workDate: DateTime) {
    dailyWorkEntries(userId: $userId, taskId: $taskId, workDate: $workDate) {
      id
      description
      workDate
      createdAt
      updatedAt
      user {
        id
        name
        email
      }
      task {
        id
        title
      }
      createdBy {
        id
        name
      }
    }
  }
`;

export const DAILY_WORK_REPORT_QUERY = gql`
  query DailyWorkReport($workDate: DateTime!, $userId: ID, $taskId: ID) {
    dailyWorkReport(workDate: $workDate, userId: $userId, taskId: $taskId) {
      id
      description
      workDate
      createdAt
      updatedAt
      user {
        id
        name
        email
      }
      task {
        id
        title
      }
      createdBy {
        id
        name
      }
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
      createdAt
      updatedAt
    }
  }
`;
