import { gql } from "@apollo/client";

export const LOGIN_MUTATION = gql`
  mutation Login($email: String!, $password: String!) {
    login(email: $email, password: $password) {
      token
      user {
        id
        name
        email
        role
        status
        avatarId
      }
    }
  }
`;

export const UPDATE_MY_AVATAR_MUTATION = gql`
  mutation UpdateMyAvatar($avatarId: String!) {
    updateMyAvatar(avatarId: $avatarId) {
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

export const CREATE_EMPLOYEE_MUTATION = gql`
  mutation CreateEmployee($input: CreateEmployeeInput!) {
    createEmployee(input: $input) {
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

export const SET_EMPLOYEE_STATUS_MUTATION = gql`
  mutation SetEmployeeStatus($employeeId: ID!, $status: EmployeeStatus!) {
    setEmployeeStatus(employeeId: $employeeId, status: $status) {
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

export const DEACTIVATE_EMPLOYEE_MUTATION = gql`
  mutation DeactivateEmployee($employeeId: ID!) {
    deactivateEmployee(employeeId: $employeeId) {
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

export const REACTIVATE_EMPLOYEE_MUTATION = gql`
  mutation ReactivateEmployee($employeeId: ID!) {
    reactivateEmployee(employeeId: $employeeId) {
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

export const DELETE_EMPLOYEE_MUTATION = gql`
  mutation DeleteEmployee($employeeId: ID!) {
    deleteEmployee(employeeId: $employeeId)
  }
`;

export const CREATE_TASK_MUTATION = gql`
  mutation CreateTask($input: CreateTaskInput!) {
    createTask(input: $input) {
      id
      title
      description
      status
      priority
      deadline
      createdAt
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

export const UPDATE_TASK_STATUS_MUTATION = gql`
  mutation UpdateTaskStatus($taskId: ID!, $status: TaskStatus!) {
    updateTaskStatus(taskId: $taskId, status: $status) {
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

export const DELETE_TASK_MUTATION = gql`
  mutation DeleteTask($taskId: ID!) {
    deleteTask(taskId: $taskId)
  }
`;

export const CREATE_DAILY_WORK_ENTRY_MUTATION = gql`
  mutation CreateDailyWorkEntry($input: CreateDailyWorkEntryInput!) {
    createDailyWorkEntry(input: $input) {
      id
      description
      workDate
      adminSeen
      adminSeenAt
      createdAt
      user {
        id
        name
      }
      createdBy {
        id
        name
      }
    }
  }
`;

export const MARK_DAILY_WORK_AS_SEEN_MUTATION = gql`
  mutation MarkDailyWorkAsSeen($id: ID!) {
    markDailyWorkAsSeen(id: $id) {
      id
      adminSeen
      adminSeenAt
    }
  }
`;

export const DELETE_DAILY_WORK_ENTRY_MUTATION = gql`
  mutation DeleteDailyWorkEntry($id: ID!) {
    deleteDailyWorkEntry(id: $id)
  }
`;

export const CREATE_NOTE_MUTATION = gql`
  mutation CreateNote($input: CreateNoteInput!) {
    createNote(input: $input) {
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

export const UPDATE_NOTE_MUTATION = gql`
  mutation UpdateNote($noteId: ID!, $input: UpdateNoteInput!) {
    updateNote(noteId: $noteId, input: $input) {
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

export const DELETE_NOTE_MUTATION = gql`
  mutation DeleteNote($noteId: ID!) {
    deleteNote(noteId: $noteId)
  }
`;

export const TOGGLE_PIN_NOTE_MUTATION = gql`
  mutation TogglePinNote($noteId: ID!) {
    togglePinNote(noteId: $noteId) {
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
      createdAt
      updatedAt
    }
  }
`;

export const ARCHIVE_NOTE_MUTATION = gql`
  mutation ArchiveNote($noteId: ID!) {
    archiveNote(noteId: $noteId) {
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
      createdAt
      updatedAt
    }
  }
`;

export const RESTORE_NOTE_MUTATION = gql`
  mutation RestoreNote($noteId: ID!) {
    restoreNote(noteId: $noteId) {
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

export const UPDATE_FLOATING_NOTE_STATE_MUTATION = gql`
  mutation UpdateFloatingNoteState(
    $noteId: ID!
    $input: UpdateFloatingNoteStateInput!
  ) {
    updateFloatingNoteState(noteId: $noteId, input: $input) {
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
      createdAt
      updatedAt
    }
  }
`;

export const LINK_NOTE_TO_TASK_MUTATION = gql`
  mutation LinkNoteToTask($noteId: ID!, $taskId: ID!) {
    linkNoteToTask(noteId: $noteId, taskId: $taskId)
  }
`;

export const UNLINK_NOTE_FROM_TASK_MUTATION = gql`
  mutation UnlinkNoteFromTask($noteId: ID!, $taskId: ID!) {
    unlinkNoteFromTask(noteId: $noteId, taskId: $taskId)
  }
`;
