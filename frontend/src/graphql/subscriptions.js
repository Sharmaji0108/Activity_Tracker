export const ACTIVITY_UPDATED_SUBSCRIPTION = `
  subscription ActivityUpdated {
    activityUpdated {
      type
      message
      timestamp
      user {
        id
        name
        email
        role
        status
      }
      task {
        id
        title
        status
        priority
        deadline
        assignedTo {
          id
          name
        }
      }
      dailyWorkEntry {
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
        task {
          id
          title
        }
      }
    }
  }
`;
