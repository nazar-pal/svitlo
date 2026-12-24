export const en = {
  common: {
    cancel: 'Cancel',
    delete: 'Delete',
    remove: 'Remove',
    error: 'Error',
    optional: 'Optional',
    loading: 'Loading...',
    unknown: 'Unknown',
    signIn: 'Sign In',
    signOut: 'Sign Out',
    ok: 'OK',
    actions: 'Actions',
    close: 'Close',
    done: 'Done',
    previousField: 'Previous field',
    nextField: 'Next field',
    discard: 'Discard',
    discardChanges: 'Discard changes?',
    discardChangesDesc: 'What you entered will be lost.',
    submit: 'Submit',
    menu: 'Menu',
    create: 'Create',
    continue: 'Continue'
  },

  tabs: {
    home: 'Home',
    maintenance: 'Maintenance',
    activity: 'Activity',
    members: 'Members'
  },

  drawer: {
    organization: 'Organization',
    createOrganization: 'Create Organization',
    invitations: 'Invitations',
    invitedBy: 'Invited by {{name}}',
    rename: 'Rename',
    delete: 'Delete',
    leave: 'Leave',
    deviceLanguage: 'Device Language',
    menuWithInvitations_one: 'Menu, 1 pending invitation',
    menuWithInvitations_other: 'Menu, {{count}} pending invitations'
  },

  generatorStatus: {
    running: 'Running',
    resting: 'Resting',
    available: 'Available'
  },

  home: {
    noOrganizations: 'No Organizations',
    noOrganizationsDesc:
      'Create an organization or accept an invitation to get started.',
    noGenerators: 'No Generators',
    noGeneratorsAdminDesc: 'Add your first generator to start tracking.',
    noGeneratorsDesc: 'No generators assigned to you yet.',
    addGenerator: 'Add Generator',
    add: 'Add',
    myActiveSession: 'My Active Run'
  },

  activity: {
    noActivity: 'No Activity',
    noActivityDesc:
      'Activity from generator runs and maintenance will appear here.',
    active: 'Active',
    run: 'Run',
    maintenance: 'Maintenance',
    inProgress: 'In progress',
    noActivityRecorded: 'No activity recorded',
    unknownGenerator: 'Unknown generator',
    unknownTask: 'Unknown task'
  },

  filters: {
    all: 'All',
    sessions: 'Runs',
    maintenance: 'Maintenance'
  },

  maintenanceTab: {
    noMaintenance: 'No Maintenance',
    noMaintenanceDesc:
      'Add maintenance templates to your generators to track service schedules.',
    noMaintenanceNoGenerators: 'Add a generator first to plan its maintenance.',
    noMaintenanceMember:
      'Maintenance tasks for the generators assigned to you will appear here.',
    overdue: 'Overdue',
    dueSoon: 'Due Soon',
    upcoming: 'Upcoming',
    record: 'Record',
    unknownGenerator: 'Unknown generator'
  },

  members: {
    searchMembers: 'Search members',
    noResults: 'No results for "{{query}}"',
    members: 'Members',
    membersCount: 'Members ({{count}})',
    noMatchingMembers: 'No matching members',
    noMembersYet: 'No members yet',
    admin: 'Admin',
    you: 'You',
    pendingInvitations: 'Pending Invitations',
    invitationWaitingToAccept: 'Waiting for user to accept',
    removeMember: 'Remove Member',
    removeMemberDesc:
      'This will remove the member and reassign their generators to you.'
  },

  generator: {
    newGenerator: 'New Generator',
    addDesc: 'Add a generator to start tracking its usage and maintenance.',
    title: 'Title',
    titlePlaceholder: 'e.g. "Back Yard Generator"',
    model: 'Model',
    modelPlaceholder: 'e.g. "Honda EU2200i"',
    description: 'Description',
    descriptionPlaceholder: 'Location, serial number, notes...',
    titleRequired: 'Title is required',
    modelRequired: 'Model is required',

    generatorDetails: 'Generator Details',
    back: 'Back',
    next: 'Next',
    configureDesc: '{{model}} \u2014 configure specs and maintenance schedule.',
    autoFillAI: 'Auto-fill with AI',
    autoFillAIDesc:
      'Research your generator model and suggest specs and maintenance tasks automatically.',
    enterManually: 'Enter manually',
    enterManuallyDesc: 'Set up generator specs and maintenance tasks yourself.',
    researching: 'Researching {{model}}...',
    aiOfflineRetry: "You're offline. Try again once you're back online.",
    aiErrorRetry: "Couldn't reach the AI. Tap to try again.",
    startOver: 'Start Over',
    startOverConfirm:
      'Go back to choosing between AI and manual entry? The limits and tasks on this step will be lost.',
    modelChanged: 'Model Changed',
    modelChangedDesc:
      'These limits and tasks were suggested for \u201c{{model}}\u201d. Start over for the new model?',
    keepPlan: 'Keep Plan',
    checkTasks:
      'Some maintenance tasks are incomplete. Fix the marked fields or clear the checkbox next to a task to skip it.',
    checkLimits: 'Check the Limits',
    checkLimitsDesc:
      'Fix the marked fields at the top of this step to save the generator.',
    maxRunHours: 'Max Run Hours',
    restHours: 'Rest Hours',
    warningThresholdPct: 'Warning Threshold %',
    warningThresholdDesc: 'Warning appears at this percentage of max run hours',
    maintenanceTasks: 'Maintenance Tasks',
    addMaintenanceTask: 'Add Maintenance Task',

    settings: 'Settings',
    generatorTitle: 'Generator title',
    generatorModel: 'Generator model',
    deleteGenerator: 'Delete Generator',
    deleteGeneratorConfirm:
      'Are you sure you want to delete "{{title}}"? This cannot be undone.',
    unassign: 'Unassign',
    unassignConfirm: 'Remove this user from this generator?',

    lifetimeHours: 'Lifetime: {{hours}}',
    readyToRun: 'Tap to start',
    tapToStop: 'Tap to stop',
    startGenerator: 'Start Generator',
    stopGenerator: 'Stop Generator',
    elapsed: '{{hours}} elapsed',
    max: '{{hours}} max',
    required: '{{hours}} required',
    remaining: '{{time}} remaining',
    overdue: 'overdue',

    deleteRun: 'Delete Run',
    deleteRunConfirm: 'Are you sure you want to delete this run?',
    deleteRecord: 'Delete Record',
    deleteRecordConfirm:
      'Are you sure you want to delete this maintenance record?',

    generatorIsResting: 'Generator is Resting',
    restingStartWarning:
      "It's recommended to let the generator rest before starting again. Starting now may reduce its lifespan.",
    startAnyway: 'Start Anyway',

    logSessionDesc:
      'Retroactively record a generator run by specifying the start and end times.',
    startTime: 'Start Time',
    endTime: 'End Time'
  },

  maintenanceTemplate: {
    defineDesc: 'Define a recurring maintenance task for this generator.',
    taskName: 'Task Name',
    taskNamePlaceholder: 'e.g. "Oil Change", "Air Filter"',
    instructionsPlaceholder: 'Instructions or notes...',
    triggerType: 'Trigger Type',
    byHours: 'By Hours',
    byCalendar: 'By Calendar',
    whicheverFirst: 'Whichever First',
    hoursInterval: 'Hours Interval',
    hoursIntervalPlaceholder: 'e.g. 100',
    hoursIntervalDesc: 'Maintenance due after this many run hours',
    calendarDays: 'Calendar Days',
    calendarDaysPlaceholder: 'e.g. 30',
    calendarDaysDesc: 'Maintenance due after this many days',
    hours: 'Hours',
    calendar: 'Calendar',
    first: 'First',
    runHoursBetween: 'Run hours between maintenance',
    daysBetween: 'Days between maintenance',
    oneTimeTask: 'One-time task',
    noTemplates: 'No maintenance templates',
    neverPerformed: 'Never performed',
    onceAtHours: 'Once at {{hours, number}}h',
    onceAtDays: 'Once at {{days}}',
    onceAtBoth: 'Once at {{hours, number}}h or {{days}}',
    everyHours: 'Every {{hours, number}}h',
    everyDays: 'Every {{days}}',
    everyBoth: '{{hours, number}}h or {{days}}',
    last: 'Last: {{date}}',
    schedule: 'Schedule',
    nextDue: 'Next Due',
    instructions: 'Instructions',
    recordNow: 'Record Maintenance',
    lastPerformed: 'Last Performed',
    completed: 'Completed',
    deleteTask: 'Delete Task',
    deleteTaskConfirm:
      'Are you sure you want to delete this task? All associated records will also be deleted.'
  },

  maintenanceRecord: {
    logDesc: 'Log that this maintenance work has been completed.',
    notes: 'Notes',
    notesPlaceholder: 'Any observations or details...'
  },

  aiSuggestions: {
    sources: 'Sources',
    offline: 'Offline',
    offlineDesc: 'Internet connection is required for AI suggestions.',
    failedToGet: 'Failed to get suggestions',
    genericWarning:
      "This is a generic maintenance template. Verify the values against your generator's documentation.",
    limitsNotFound:
      "The AI didn't find every limit, so the missing ones were filled in with default values. Check them before saving.",
    genericTitle: 'No specific data found',
    genericPrompt:
      "We couldn't find manufacturer maintenance data for this model. Would you like to use a generic template as a starting point?",
    useTemplate: 'Use Template',
    noThanks: 'No Thanks',
    timeout: 'The request timed out. Please try again.',
    consentTitle: 'Use Google Gemini?',
    consentDesc:
      'To suggest limits and maintenance tasks, Svitlo sends the generator model and description you entered to Google Gemini, an AI service from Google. Please leave personal information out of the description.',
    consentAllow: 'Allow',
    consentDeny: 'Don\u2019t Allow',
    unavailableTitle: 'AI is unavailable',
    unavailablePrompt:
      "The AI couldn't look up this model right now. You can try again later or start from a generic template.",
    signedOut: 'Sign in again to use AI suggestions.',
    limitReached:
      "You've reached the daily limit for AI suggestions. Try again tomorrow or enter the details manually.",
    cannotOpenLink: "Couldn't open this link."
  },

  organization: {
    createDesc: 'Create an organization to start managing generators.',
    organizationName: 'Organization Name',
    namePlaceholder: 'e.g. My Workshop',
    renameDesc: 'Change the name of your organization.',
    inviteDesc: 'Enter the email address of the person you want to invite.',
    emailAddress: 'Email Address',
    emailPlaceholder: 'employee@example.com',
    inviteHint: 'The invitation will appear when they sign in with this email',
    deleteOrg: 'Delete Organization',
    deleteOrgDesc:
      'This will permanently delete all generators, runs, maintenance records, and member associations. This action cannot be undone.',
    typeToConfirm: 'Type \u201c{{name}}\u201d to confirm',
    nameDoesNotMatch: 'Name does not match',
    orgCreated: '"{{name}}" created',
    joinedOrg: 'Joined "{{name}}"',
    orgDeleted: '"{{name}}" deleted',
    leaveOrg: 'Leave Organization',
    leaveOrgDesc:
      'You will be unassigned from all generators in \u201c{{name}}\u201d. To rejoin, an admin will need to invite you again.',
    leftOrg: 'Left "{{name}}"',
    orgInvitation: 'Organization Invitation',
    invitedToJoin: '{{inviter}} invited you to join {{org}}',
    decline: 'Decline',
    accept: 'Accept'
  },

  auth: {
    welcome: 'Welcome to Svitlo',
    welcomeDesc: 'Sign in with your Apple ID to get started.',
    privacyPolicy: 'Privacy Policy',
    agreeToPolicy: 'By continuing, you agree to the',
    privacyPolicyLink: 'Privacy Policy',
    useEmailInstead: 'Use email instead',
    createAccount: 'Create account',
    signInWithEmail: 'Sign in with email',
    name: 'Name',
    namePlaceholder: 'Your name',
    email: 'Email',
    emailPlaceholder: 'you@example.com',
    password: 'Password',
    createPassword: 'Create a password',
    enterPassword: 'Enter your password',
    passwordHint: 'At least 8 characters',
    confirmPassword: 'Confirm Password',
    confirmPasswordPlaceholder: 'Confirm your password',
    creatingAccount: 'Creating account...',
    signingIn: 'Signing in...',
    signIn: 'Sign in',
    signUp: 'Sign up',
    alreadyHaveAccount: 'Already have an account? ',
    dontHaveAccount: "Don't have an account? ",
    somethingWentWrong: 'Something went wrong',
    sessionExpired: 'Session expired',
    sessionExpiredDesc:
      'Sign in again to resume syncing your data. Your local data is safe and will not be lost.',
    signedInWithEmail: 'Signed in with email?',
    notNow: 'Not now',
    completeName: "What's your name?",
    completeNameDesc: 'Enter your name to continue.',
    differentAccount: 'Different account detected',
    differentAccountDesc:
      'You signed in with a different account than the one stored on this device. To switch accounts, please sign out first. Your current sign-in has been cancelled.',
    networkError:
      "Couldn't reach the server. Check your connection and try again.",
    appleSignInFailed: "Couldn't sign in with Apple. Please try again.",
    accountNotLinked:
      "An account with this email already exists and can't be opened with Sign in with Apple. Write to the contact address in the Privacy Policy and we'll help.",
    tooManyAttempts: 'Too many attempts. Wait a moment and try again.'
  },

  startup: {
    restoringSession: 'Restoring your session\u2026',
    syncing: 'Syncing your data\u2026',
    syncingProgress: 'Syncing your data\u2026 {{percentage}}%',
    takingLong: 'Taking longer than expected?',
    errorTitle: 'Something went wrong',
    databaseError:
      "The app couldn't open the data stored on this device. Try again. If that doesn't help, free up some storage or sign out.",
    unexpectedError: 'An unexpected error occurred. Please try again.',
    tryAgain: 'Try Again'
  },

  account: {
    delete: 'Delete Account',
    deleting: 'Deleting account\u2026',
    deleteTitle: 'Delete your account?',
    deleteDesc:
      'This permanently deletes your account and every organization you manage, with all its generators, runs and maintenance history, for every member. Runs and records you added in other organizations stay there without your name. This cannot be undone.',
    deleteOffline: 'You need an internet connection to delete your account.',
    deleteSignInFirst:
      'Your session has expired. Sign in again, then delete your account.',
    deleteFailed: "Couldn't delete your account. Please try again."
  },

  sync: {
    changesNotSynced_one: '1 change could not be synced',
    changesNotSynced_other: '{{count}} changes could not be synced',
    syncError: 'Sync error',
    syncingChanges: 'Syncing changes\u2026',
    sessionExpired: 'Session expired',
    offline: 'Offline \u2014 changes saved locally',
    connecting: 'Connecting\u2026',
    allSynced: 'All changes synced',
    expiredWithChanges_one:
      'Session expired \u2014 1 change waiting to sync. Your data is safe.',
    expiredWithChanges_other:
      'Session expired \u2014 {{count}} changes waiting to sync. Your data is safe.',
    expiredNoChanges: 'Session expired \u2014 sign in to resume syncing.',
    dismiss: 'Dismiss',
    details: 'Details',
    rejectedTitle: 'Changes not saved',
    rejectedDesc:
      'The server did not accept these changes, so they are being undone on this device.',
    rejectedReasonUnknown: 'The server did not accept this change.',
    clearRejected: 'Clear list',
    rejectedOpInsert: 'Not added',
    rejectedOpUpdate: 'Edit not saved',
    rejectedOpDelete: 'Not deleted',
    rejectedItemOrganization: 'Organization',
    rejectedItemMembership: 'Membership',
    rejectedItemInvitation: 'Invitation',
    rejectedItemGenerator: 'Generator',
    rejectedItemAssignment: 'Generator assignment',
    rejectedItemRun: 'Run',
    rejectedItemMaintenanceTask: 'Maintenance task',
    rejectedItemMaintenanceRecord: 'Maintenance record',
    rejectedItemProfile: 'Profile',
    rejectedItemOther: 'Change'
  },

  update: {
    available: 'Update Available',
    restartDesc: 'Restart to get the latest version',
    restart: 'Restart'
  },

  assignedMembers: {
    title: 'Assigned Members',
    assign: 'Assign',
    noMembersAssigned: 'No members assigned'
  },

  scope: {
    filter: 'Filter',
    organization: 'Organization',
    myGenerators: 'My Generators',
    generator: 'Generator'
  },

  edit: {
    startTime: 'Start Time',
    endTime: 'End Time',
    performedAt: 'Performed At',
    notes: 'Notes',
    optionalNotes: 'Optional notes...'
  },

  validation: {
    enterEmail: 'Please enter your email',
    validEmail: 'Please enter a valid email',
    enterPassword: 'Please enter your password',
    enterName: 'Please enter your name',
    passwordMinLength: 'Password must be at least 8 characters',
    passwordsDoNotMatch: 'Passwords do not match',
    mustBeValidEmail: 'Must be a valid email address',
    minPercent: 'Must be at least 1%',
    maxPercent: 'Must be at most 100%',
    required: 'Required for the selected trigger type',
    atLeastOneField: 'At least one field must be provided',
    mustNotBeEmpty: 'Must not be empty',
    mustBePositive: 'Must be greater than 0',
    mustBePositiveInt: 'Must be a positive integer',
    endBeforeStart: 'End time must be after start time'
  },

  due: {
    overdueHours: '{{hours}} overdue',
    overdueDays: '{{days}}d overdue',
    overdue: 'overdue',
    inHours: 'in {{hours}}',
    inDays: 'in {{days}}d'
  },

  screens: {
    logPastRun: 'Log Past Run',
    newTask: 'New Task',
    recordMaintenance: 'Record Maintenance',
    editRun: 'Edit Run',
    editMaintenance: 'Edit Maintenance',
    newOrganization: 'New Organization',
    inviteMember: 'Invite Member',
    renameOrganization: 'Rename Organization',
    taskDetails: 'Task Details',
    editTask: 'Edit Task'
  },

  invitations: {
    new_one: 'New Invitation',
    new_other: '{{count}} New Invitations',
    pending_one: 'You have a pending organization invitation',
    pending_other: 'You have {{count}} pending organization invitations',
    view: 'View'
  },

  signOut: {
    unsyncedChanges: 'Unsynced changes',
    unsyncedDesc_one:
      "You have 1 change that hasn't been synced yet. Signing out will permanently delete it.",
    unsyncedDesc_other:
      "You have {{count}} changes that haven't been synced yet. Signing out will permanently delete them.",
    signInFirst: 'Sign in again first to sync your data.',
    syncFirst:
      'To keep your data, connect to the internet and wait for syncing to finish.',
    unknownChangesDesc:
      "The app couldn't check for changes that haven't been synced yet. If there are any, signing out will permanently delete them.",
    signOutAnyway: 'Sign out anyway'
  },

  errors: {
    generatorNotFound: 'Generator not found',
    sessionNotFound: 'Run not found',
    memberNotFound: 'Member not found',
    organizationNotFound: 'Organization not found',
    templateNotFound: 'Template not found',
    recordNotFound: 'Record not found',
    invitationNotFound: 'Invitation not found',
    maintenanceTemplateNotFound: 'Maintenance template not found',

    notAuthorizedForGenerator: 'Not authorized for this generator',
    onlyAdminCanRemoveMembers: 'Only admin can remove members',
    onlyAdminCanCreateTemplates: 'Only admin can create maintenance templates',
    onlyAdminCanUpdateTemplates: 'Only admin can update maintenance templates',
    onlyAdminCanDeleteTemplates: 'Only admin can delete maintenance templates',
    onlyAdminCanUpdateGenerators: 'Only admin can update generators',
    onlyAdminCanCreateGenerators: 'Only admin can create generators',
    onlyAdminCanDeleteGenerators: 'Only admin can delete generators',
    onlyAdminCanAssignUsers: 'Only admin can assign users to generators',
    onlyAdminCanUnassignUsers: 'Only admin can unassign users from generators',
    onlyAdminCanInvite: 'Only admin can invite',
    onlyAdminCanCancelInvitations: 'Only admin can cancel invitations',
    onlyAdminCanRenameOrg: 'Only admin can rename organization',
    onlyAdminCanDeleteOrg: 'Only admin can delete organization',
    adminCannotLeave: 'Admin cannot leave their own organization',
    onlyOwnerOrAdminCanModify:
      'Only the person who logged this or the admin can change it',

    generatorAlreadyActive: 'Generator is already running',
    cannotDeleteActiveSession: 'Cannot delete an in-progress run',
    sessionAlreadyStopped: 'Run is already stopped',
    cannotEditActiveSession: 'Cannot edit an in-progress run',
    startBeforeEnd: 'Start time must be before end time',
    endTimeInFuture: 'End time cannot be in the future',
    performedTimeInFuture: 'Performed time cannot be in the future',

    notMemberOfOrg: 'Not a member of this organization',
    invitationAlreadySent: 'Invitation already sent to this email',
    invitationNotForYou: 'This invitation is not for you',
    emailNotVerified:
      'Your email address is not verified, so you cannot accept or decline invitations',
    alreadyMember: 'Already a member of this organization',

    templateNotForGenerator: 'Template does not belong to this generator',
    hoursIntervalRequired: 'Hours interval required for this trigger type',
    calendarDaysRequired: 'Calendar days required for this trigger type',
    userNotOrgMember: 'User is not a member of this organization',
    userAlreadyAssigned: 'User is already assigned to this generator',
    userNotAssigned: 'User is not assigned to this generator',
    maintenanceTaskValidationFailed: '"{{taskName}}" has invalid data'
  },

  privacy: {
    title: 'Privacy Policy',
    subtitle: 'Svitlo \u2014 Generator Tracking & Maintenance',
    metaDescription:
      'What data the Svitlo app and website collect, how it is used, and how to delete it.',
    effectiveDate: 'Effective date: {{date}}',
    intro:
      'Svitlo (\u201Cwe\u201D, \u201Cour\u201D, \u201Cthe app\u201D) is a mobile application for tracking power generator usage and maintenance. This policy explains what data the app and its website collect and how we use it.',
    whatWeCollectTitle: 'What We Collect',
    whatWeCollectBody:
      'Account: when you sign in with Apple, we receive your name, your email address (or Apple\u2019s private relay address if you choose to hide yours) and an identifier for your Apple account. We use them to create and identify your account.\n\nGenerator and run data: the app stores what you and your team enter. This includes organizations and their members, the email addresses of people you invite, generators, runs (start and stop times and who recorded them), maintenance tasks, and maintenance records with their notes.\n\nSign-in sessions: when you sign in, our server records the IP address and device information (user agent) sent with the request.\n\nAI suggestions: if you ask for them, the generator model and description you entered are processed as described under \u201CAI Suggestions\u201D.\n\nApp updates: when the app checks for updates, it sends its version, your device platform and a random installation identifier to Expo. If the app crashed during or shortly after launch, the next check also includes the error message.\n\nWebsite: if you join the waitlist on our website, we collect your email address and language.\n\nAbuse protection: to limit abusive requests in the app and on the website, our server counts requests for a short time. It stores each count with your IP address or, for AI suggestions, with a hashed form of your email address, and normally deletes it after about two days.',
    whatWeDoNotCollectTitle: 'What We Do NOT Collect',
    whatWeDoNotCollectBody:
      'We do not collect advertising identifiers, location data, or device sensor data. We do not use analytics or tracking SDKs. We do not display advertisements.',
    aiTitle: 'AI Suggestions',
    aiBody:
      'AI suggestions are optional. When you request them, the app sends the generator model, its description and your app language to our server, which passes them to Google Gemini to look up maintenance information and suggest a plan. Your name and email address are not included. Please do not put personal information in the generator description if you use this feature. You can always fill in the specifications yourself instead.',
    dataSharingTitle: 'Data Sharing',
    dataSharingBody:
      'We do not sell or rent your personal data.\n\nOther people in Svitlo: members of an organization can see each other\u2019s names and email addresses. The administrator sees all of the organization\u2019s generators, runs and maintenance data; members see the generators assigned to them. People you invite can see your name, your email address and the organization\u2019s name.\n\nService providers: Svitlo relies on the services below, and each receives the data it needs for its part.\n\u2022 Apple: Sign in with Apple\n\u2022 Neon (neon.tech): hosts our database\n\u2022 PowerSync (powersync.com): synchronizes app data between our database and your devices, using servers in the United States\n\u2022 Expo (expo.dev): hosts our server and website and delivers app updates\n\u2022 Google Gemini: generates AI suggestions\n\u2022 Resend (resend.com): stores waitlist email addresses',
    dataStorageTitle: 'Data Storage & Security',
    dataStorageBody:
      'Your data is stored on your device in a local SQLite database and synchronized through PowerSync to a PostgreSQL database hosted by Neon. This makes it available offline, on your other devices and to other members of your organization. Data in transit is encrypted via HTTPS/TLS. Our server verifies your identity with Sign in with Apple.',
    dataDeletionTitle: 'Data Deletion',
    dataDeletionBody:
      'You can delete your account in the app at any time: open the menu and choose \u201CDelete Account\u201D. This requires an internet connection and cannot be undone. It deletes your name, email address, sign-in sessions, memberships and invitations, as well as every organization you administer together with its generators, runs and maintenance data, for all of its members. Runs and maintenance records you added in organizations administered by someone else stay with those organizations, but no longer show your name or email address. If you recently used AI suggestions, the hashed form of your email address described under \u201CAbuse protection\u201D is not deleted at once, but normally after about two days.\n\nYou can also email us at {{email}} to delete your account or to remove your address from the website waitlist. We will do so within 30 days of your request.',
    childrenTitle: "Children's Privacy",
    childrenBody:
      'Svitlo is not directed at children under 13. We do not knowingly collect data from children.',
    changesTitle: 'Changes to This Policy',
    changesBody:
      'We may update this policy from time to time. The updated version will be posted at this URL with a new effective date.',
    contactTitle: 'Contact',
    contactBody:
      'If you have questions about this policy, contact us at {{email}}.'
  },

  landing: {
    metaTitle: 'Svitlo \u2014 generator tracking and maintenance app',
    metaDescription:
      'Track generator run hours, plan maintenance and share generators with your team. Works offline on iPhone.',
    tagline:
      'Track, maintain, and manage your power generators \u2014 all from one app.',
    featuresTitle: 'Everything You Need',
    featuresSubtitle:
      'From session tracking to AI-powered maintenance \u2014 all in one place.',
    feature1Title: 'One-Tap Sessions',
    feature1Desc:
      'Start and stop generator sessions with one tap. Track total runtime automatically.',
    feature2Title: 'Smart Maintenance',
    feature2Desc:
      'Schedule maintenance by runtime hours or calendar days. See what is upcoming, due soon or overdue.',
    feature3Title: 'AI-Powered Suggestions',
    feature3Desc:
      'Get a maintenance plan suggested by AI for your generator model, then review and adjust it.',
    feature4Title: 'Team Management',
    feature4Desc:
      'Create organizations, invite team members, and control access with role-based permissions.',
    feature5Title: 'Works Offline',
    feature5Desc:
      'All data is stored locally and syncs automatically when you\u2019re back online.',
    feature6Title: 'Run Limits & Rest',
    feature6Desc:
      'Set maximum run times and required rest periods. See when a running generator approaches its limit.',
    howItWorksTitle: 'How It Works',
    step1Title: 'Add Your Generators',
    step1Desc:
      'Set up generators with run limits, rest periods, and maintenance schedules.',
    step2Title: 'Track Sessions',
    step2Desc: 'Start and stop sessions to log runtime hours automatically.',
    step3Title: 'Stay on Schedule',
    step3Desc:
      'Open the app to see which maintenance is due next, by run hours or by calendar.',
    aiTitle: 'Powered by AI',
    aiDesc:
      'Enter your generator\u2019s model and Svitlo uses AI to look up its maintenance information and suggest service tasks, run limits and rest periods. You review and adjust every suggestion before saving.',
    heroTitle: 'Keep the Power Running',
    learnMore: 'Learn More',
    stat1Label: 'Offline-First',
    stat1Desc: 'Works without internet',
    stat2Label: 'AI-Powered',
    stat2Desc: 'Smart maintenance',
    stat3Label: 'Team Ready',
    stat3Desc: 'Multi-user access',
    stat4Label: 'Real-Time',
    stat4Desc: 'Live session tracking',
    useCasesTitle: 'Built for Every Scenario',
    useCasesSubtitle:
      'From a single home backup to a fleet of industrial generators.',
    useCase1Title: 'Construction Sites',
    useCase1Desc:
      'Track multiple generators across job sites. Know exactly when each unit needs service.',
    useCase2Title: 'Agriculture & Farms',
    useCase2Desc:
      'Keep irrigation and farm equipment generators running reliably through every season.',
    useCase3Title: 'Homes & Offices',
    useCase3Desc:
      'Track your backup generator and check what needs service before the next outage.',
    useCase4Title: 'Events & Venues',
    useCase4Desc:
      'Coordinate generator operations for festivals, markets, and outdoor events.',
    madeInUkraine: 'Made in Ukraine',
    madeInUkraineDesc:
      'Born from real experience managing generators during power outages. Built for reliability when it matters most.',
    free: 'Free to get started.',
    copyright: '\u00A9 {{year}} Svitlo',
    ctaTitle: 'Ready to Get Started?',
    ctaDesc:
      'Download Svitlo and take control of your generator maintenance today.',
    emailPlaceholder: 'Enter your email',
    notifyMe: 'Notify Me',
    waitlistSuccess:
      "You're on the list! We'll email you when Svitlo is available on Android.",
    waitlistErrorInvalid: 'Please enter a valid email address.',
    waitlistErrorTooMany: 'Too many attempts. Please try again later.',
    waitlistErrorGeneric: 'Something went wrong. Please try again.',
    notifyMeSubmitting: 'Sending...',
    appStoreCta: 'Get it on the App Store',
    testflightCta: 'Try on TestFlight',
    testflightNote: 'Free beta access — no App Store needed.',
    waitlistAltLabel: 'On Android? Get notified at launch.',
    or: 'or',
    opensInNewTab: 'opens in a new tab',
    screenshotHome: 'Svitlo app home screen showing generator details',
    screenshotRunning: 'Svitlo app showing an active generator session',
    screenshotMembers: 'Svitlo app showing team member management'
  },

  time: {
    hours: '{{value, number}}h',
    minutes: '{{value, number}}m',
    days_one: '{{count}} day',
    days_other: '{{count}} days'
  },

  formats: {
    dateTimeShort: 'MMM d, HH:mm'
  }
} as const
