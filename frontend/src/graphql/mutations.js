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
      }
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
      createdAt
    }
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

export const CREATE_DAILY_WORK_ENTRY_MUTATION = gql`
  mutation CreateDailyWorkEntry($input: CreateDailyWorkEntryInput!) {
    createDailyWorkEntry(input: $input) {
      id
      description
      workDate
      createdAt
      user {
        id
        name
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
