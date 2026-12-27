export type SupportedLanguage = 'en' | 'nl' | 'pap' | 'es';

export interface Translations {
  common: {
    appName: string;
    tagline: string;
    loading: string;
    save: string;
    saved: string;
    saving: string;
    cancel: string;
    submit: string;
    confirm: string;
    back: string;
    next: string;
    search: string;
    logout: string;
    profile: string;
    actions: string;
    status: string;
    date: string;
    error: string;
    success: string;
    language: string;
    downloadPdf: string;
  };
  auth: {
    clientLoginTitle: string;
    adminLoginTitle: string;
    scoringLoginTitle: string;
    usernameOrEmail: string;
    username: string;
    password: string;
    loginButton: string;
    twoFactorTitle: string;
    twoFactorSubtitle: string;
    twoFactorCode: string;
    verifyCode: string;
    forgotPassword: string;
    activateAccountTitle: string;
    newPassword: string;
    confirmPassword: string;
    activateButton: string;
  };
  client: {
    welcome: string;
    dashboardSubtitle: string;
    assignedAssessments: string;
    newTab: string;
    inProgressTab: string;
    completedTab: string;
    startAssessment: string;
    continueAssessment: string;
    viewResults: string;
    resultsPendingApproval: string;
    dueDate: string;
    priority: string;
    estimatedMinutes: string;
    instructionsTitle: string;
    readInstructionsFirst: string;
    mandatoryNotice: string;
    reviewBeforeSubmit: string;
    confirmSubmitDialog: string;
    submissionSuccess: string;
  };
  admin: {
    navDashboard: string;
    navTestLibrary: string;
    navAssignments: string;
    navClients: string;
    navGroups: string;
    navScoring: string;
    navAudit: string;
    navSettings: string;
    totalClients: string;
    activeGroups: string;
    publishedTests: string;
    activeAssignments: string;
    importTestJson: string;
    validateTest: string;
    publishTest: string;
    retireTest: string;
    createAssignment: string;
    assignToGroup: string;
    auditVerificationPassed: string;
    auditVerificationFailed: string;
  };
  scoring: {
    queueTitle: string;
    assignedTasks: string;
    startReview: string;
    quantitativeMetrics: string;
    rawScore: string;
    standardScore: string;
    percentile: string;
    severityLevel: string;
    clinicalObservations: string;
    enterObservationsPlaceholder: string;
    finalizeSignoff: string;
    approvedSuccess: string;
  };
  status: {
    NEW: string;
    IN_PROGRESS: string;
    COMPLETED: string;
    PENDING_SCORING: string;
    STARTED: string;
    DONE: string;
  };
}

export const translations: Record<SupportedLanguage, Translations> = {
  en: {
    common: {
      appName: 'NAPOLI',
      tagline: 'Psychological Assessment Platform',
      loading: 'Loading...',
      save: 'Save Progress',
      saved: 'All changes saved',
      saving: 'Autosaving...',
      cancel: 'Cancel',
      submit: 'Submit Assessment',
      confirm: 'Confirm',
      back: 'Previous',
      next: 'Next',
      search: 'Search...',
      logout: 'Log Out',
      profile: 'My Profile',
      actions: 'Actions',
      status: 'Status',
      date: 'Date',
      error: 'An error occurred',
      success: 'Operation completed successfully',
      language: 'Language',
      downloadPdf: 'Download PDF Report'
    },
    auth: {
      clientLoginTitle: 'Client Assessment Portal',
      adminLoginTitle: 'Administrative Management Portal',
      scoringLoginTitle: 'Clinical Scoring Professional Portal',
      usernameOrEmail: 'Username or Email',
      username: 'Client Username',
      password: 'Password',
      loginButton: 'Sign In Securely',
      twoFactorTitle: 'Two-Factor Authentication',
      twoFactorSubtitle: 'Enter the 6-digit verification code from your authenticator app',
      twoFactorCode: 'Verification Code',
      verifyCode: 'Verify & Continue',
      forgotPassword: 'Forgot Password?',
      activateAccountTitle: 'Activate Administrator Account',
      newPassword: 'New Password (min. 10 chars)',
      confirmPassword: 'Confirm Password',
      activateButton: 'Activate & Set Password'
    },
    client: {
      welcome: 'Welcome,',
      dashboardSubtitle: 'Here are your assigned psychological questionnaires and evaluations.',
      assignedAssessments: 'Assigned Assessments',
      newTab: 'New',
      inProgressTab: 'In Progress',
      completedTab: 'Completed',
      startAssessment: 'Start Assessment',
      continueAssessment: 'Continue Assessment',
      viewResults: 'View Summary',
      resultsPendingApproval: 'Results pending professional clinical review',
      dueDate: 'Due Date',
      priority: 'Priority',
      estimatedMinutes: 'Estimated Completion Time',
      instructionsTitle: 'Instructions',
      readInstructionsFirst: 'Please read the instructions carefully before proceeding.',
      mandatoryNotice: 'Please answer all required questions in this section.',
      reviewBeforeSubmit: 'Review Responses',
      confirmSubmitDialog: 'Are you sure you want to finalize your submission? Answers cannot be modified afterwards.',
      submissionSuccess: 'Your assessment has been submitted successfully.'
    },
    admin: {
      navDashboard: 'Dashboard',
      navTestLibrary: 'Test Library',
      navAssignments: 'Assignments',
      navClients: 'Clients',
      navGroups: 'Groups',
      navScoring: 'Scoring & Results',
      navAudit: 'Audit Logs',
      navSettings: 'System Settings',
      totalClients: 'Total Clients',
      activeGroups: 'Active Groups',
      publishedTests: 'Published Tests',
      activeAssignments: 'Active Assignments',
      importTestJson: 'Import Test JSON',
      validateTest: 'Validate Schema',
      publishTest: 'Publish (Immutable)',
      retireTest: 'Retire Test',
      createAssignment: 'Assign Assessment',
      assignToGroup: 'Assign to Entire Group',
      auditVerificationPassed: 'Cryptographic hash chain verified unbroken (ISO 27001)',
      auditVerificationFailed: 'Tampering or broken link detected in audit trail'
    },
    scoring: {
      queueTitle: 'Clinical Scoring Queue',
      assignedTasks: 'Evaluation Queue',
      startReview: 'Open Assessment for Review',
      quantitativeMetrics: 'Quantitative Scales & Norms',
      rawScore: 'Raw Score',
      standardScore: 'Standard T-Score',
      percentile: 'Percentile',
      severityLevel: 'Clinical Severity',
      clinicalObservations: 'Evaluator Clinical Observations',
      enterObservationsPlaceholder: 'Enter qualitative psychological observations and diagnostic notes...',
      finalizeSignoff: 'Sign Off & Finalize Scoring',
      approvedSuccess: 'Scoring evaluation approved and sealed.'
    },
    status: {
      NEW: 'New',
      IN_PROGRESS: 'In Progress',
      COMPLETED: 'Completed',
      PENDING_SCORING: 'Pending Scoring',
      STARTED: 'Scoring Started',
      DONE: 'Scoring Done'
    }
  },
  nl: {
    common: {
      appName: 'NAPOLI',
      tagline: 'Psychologisch Beoordelingsplatform',
      loading: 'Laden...',
      save: 'Voortgang Opslaan',
      saved: 'Alles opgeslagen',
      saving: 'Automatisch opslaan...',
      cancel: 'Annuleren',
      submit: 'Vragenlijst Indienen',
      confirm: 'Bevestigen',
      back: 'Vorige',
      next: 'Volgende',
      search: 'Zoeken...',
      logout: 'Uitloggen',
      profile: 'Mijn Profiel',
      actions: 'Acties',
      status: 'Status',
      date: 'Datum',
      error: 'Er is een fout opgetreden',
      success: 'Succesvol voltooid',
      language: 'Taal',
      downloadPdf: 'Download PDF Rapport'
    },
    auth: {
      clientLoginTitle: 'Cliëntenportaal',
      adminLoginTitle: 'Beheerdersportaal',
      scoringLoginTitle: 'Portaal Beoordelend Psycholoog',
      usernameOrEmail: 'Gebruikersnaam of E-mail',
      username: 'Cliënt Gebruikersnaam',
      password: 'Wachtwoord',
      loginButton: 'Veilig Inloggen',
      twoFactorTitle: 'Tweestapsverificatie (2FA)',
      twoFactorSubtitle: 'Voer de 6-cijferige verificatiecode in',
      twoFactorCode: 'Verificatiecode',
      verifyCode: 'Verifiëren & Doorgaan',
      forgotPassword: 'Wachtwoord Vergeten?',
      activateAccountTitle: 'Beheerdersaccount Activeren',
      newPassword: 'Nieuw Wachtwoord (min. 10 tekens)',
      confirmPassword: 'Bevestig Wachtwoord',
      activateButton: 'Activeren & Wachtwoord Instellen'
    },
    client: {
      welcome: 'Welkom,',
      dashboardSubtitle: 'Hier zijn uw toegewezen psychologische vragenlijsten.',
      assignedAssessments: 'Toegewezen Tests',
      newTab: 'Nieuw',
      inProgressTab: 'Bezig',
      completedTab: 'Afgerond',
      startAssessment: 'Starten',
      continueAssessment: 'Hervatten',
      viewResults: 'Bekijk Samenvatting',
      resultsPendingApproval: 'Resultaten in afwachting van professionele beoordeling',
      dueDate: 'Vervaldatum',
      priority: 'Prioriteit',
      estimatedMinutes: 'Geschatte Invultijd',
      instructionsTitle: 'Instructies',
      readInstructionsFirst: 'Lees de instructies aandachtig door voordat u begint.',
      mandatoryNotice: 'Beantwoord alle verplichte vragen in dit onderdeel.',
      reviewBeforeSubmit: 'Controleer Antwoorden',
      confirmSubmitDialog: 'Weet u zeker dat u wilt afronden? Antwoorden kunnen hierna niet meer gewijzigd worden.',
      submissionSuccess: 'Uw antwoorden zijn succesvol verzonden.'
    },
    admin: {
      navDashboard: 'Dashboard',
      navTestLibrary: 'Testbibliotheek',
      navAssignments: 'Toewijzingen',
      navClients: 'Cliënten',
      navGroups: 'Groepen',
      navScoring: 'Scoring & Resultaten',
      navAudit: 'Auditlogboeken',
      navSettings: 'Systeeminstellingen',
      totalClients: 'Totaal Cliënten',
      activeGroups: 'Actieve Groepen',
      publishedTests: 'Gepubliceerde Tests',
      activeAssignments: 'Actieve Toewijzingen',
      importTestJson: 'Test JSON Importeren',
      validateTest: 'Schema Valideren',
      publishTest: 'Publiceren (Onveranderlijk)',
      retireTest: 'Test Intrekken',
      createAssignment: 'Test Toewijzen',
      assignToGroup: 'Toewijzen aan Groep',
      auditVerificationPassed: 'Cryptografische hashketen ononderbroken geverifieerd (ISO 27001)',
      auditVerificationFailed: 'Ketenbreuk of manipulatie gedetecteerd in auditlog'
    },
    scoring: {
      queueTitle: 'Klinische Scoringswachtrij',
      assignedTasks: 'Evaluatiewachtrij',
      startReview: 'Openen ter Beoordeling',
      quantitativeMetrics: 'Kwantitatieve Schalen & Normen',
      rawScore: 'Ruwe Score',
      standardScore: 'Standaard T-Score',
      percentile: 'Percentiel',
      severityLevel: 'Klinische Ernst',
      clinicalObservations: 'Klinische Observaties van de Beoordelaar',
      enterObservationsPlaceholder: 'Voer kwalitatieve psychologische observaties in...',
      finalizeSignoff: 'Scoring Goedkeuren & Vastleggen',
      approvedSuccess: 'Scoring goedgekeurd en verzegeld.'
    },
    status: {
      NEW: 'Nieuw',
      IN_PROGRESS: 'Bezig',
      COMPLETED: 'Afgerond',
      PENDING_SCORING: 'Wacht op Scoring',
      STARTED: 'Scoring Gestart',
      DONE: 'Scoring Afgerond'
    }
  },
  pap: {
    common: {
      appName: 'NAPOLI',
      tagline: 'Plataforma di Evaluashon Sikológiko',
      loading: 'Kargando...',
      save: 'Warda Progreso',
      saved: 'Tur kambio a keda wardá',
      saving: 'Wardando...',
      cancel: 'Kanselá',
      submit: 'Entregá Evaluashon',
      confirm: 'Konfirmá',
      back: 'Anterior',
      next: 'Siguiente',
      search: 'Buska...',
      logout: 'Sali',
      profile: 'Mi Profil',
      actions: 'Akshonnan',
      status: 'Estado',
      date: 'Fecha',
      error: 'Un fayo a sosodé',
      success: 'Kompletá ku éksito',
      language: 'Idioma',
      downloadPdf: 'Deskargá Rapòrt PDF'
    },
    auth: {
      clientLoginTitle: 'Portal di Kliente',
      adminLoginTitle: 'Portal di Maneho di Administrashon',
      scoringLoginTitle: 'Portal di Profeshonal di Evaluashon',
      usernameOrEmail: 'Nòmber di Usario òf Email',
      username: 'Nòmber di Usario di Kliente',
      password: 'Kontraseña',
      loginButton: 'Drenta ku Siguridat',
      twoFactorTitle: 'Verifikashon di Dos Paso (2FA)',
      twoFactorSubtitle: 'Hinka e kódigo di verifikashon di 6 dígito',
      twoFactorCode: 'Kódigo di Verifikashon',
      verifyCode: 'Verifiká i Kontinuá',
      forgotPassword: 'A lubidá kontraseña?',
      activateAccountTitle: 'Aktivá Kuenta di Administradó',
      newPassword: 'Nobo Kontraseña (mínimo 10 karakter)',
      confirmPassword: 'Konfirmá Kontraseña',
      activateButton: 'Aktivá i Fiksha Kontraseña'
    },
    client: {
      welcome: 'Bon biní,',
      dashboardSubtitle: 'Aki bo ta haña bo evaluashonnan sikológiko asigná.',
      assignedAssessments: 'Evaluashonnan Asigná',
      newTab: 'Nobo',
      inProgressTab: 'Den Progreso',
      completedTab: 'Kompletá',
      startAssessment: 'Kuminsá',
      continueAssessment: 'Kontinuá',
      viewResults: 'Mira Resúmen',
      resultsPendingApproval: 'Resultadonan ta pendiente pa aprobashon profeshonal',
      dueDate: 'Fecha Límite',
      priority: 'Prioridat',
      estimatedMinutes: 'Tempu Estimá pa Kompletá',
      instructionsTitle: 'Instrukshonnan',
      readInstructionsFirst: 'Por fabor lesa e instrukshonnan kuidadosamente promé ku kontinuá.',
      mandatoryNotice: 'Por fabor kontestá tur pregunta obligatorio.',
      reviewBeforeSubmit: 'Revisá Kontestanan',
      confirmSubmitDialog: 'Bo ta sigur ku bo ke finalisá? Despues di entrega no por kambia kontesta mas.',
      submissionSuccess: 'Bo evaluashon a keda entregá ku éksito.'
    },
    admin: {
      navDashboard: 'Dashboard',
      navTestLibrary: 'Biblioteka di Test',
      navAssignments: 'Asignashonnan',
      navClients: 'Klientenan',
      navGroups: 'Gruponan',
      navScoring: 'Skor i Resultadonan',
      navAudit: 'Registro di Audit',
      navSettings: 'Konfigurashon di Sistema',
      totalClients: 'Total Klientenan',
      activeGroups: 'Gruponan Aktivo',
      publishedTests: 'Testnan Publiká',
      activeAssignments: 'Asignashonnan Aktivo',
      importTestJson: 'Importá JSON di Test',
      validateTest: 'Validá Skema',
      publishTest: 'Publiká (Inmutable)',
      retireTest: 'Retirá Test',
      createAssignment: 'Asigná Test',
      assignToGroup: 'Asigná na Grupo',
      auditVerificationPassed: 'Kadena di hash kripográfiko ta intakto (ISO 27001)',
      auditVerificationFailed: 'A detektá alterashon den e registro di audit'
    },
    scoring: {
      queueTitle: 'Filanan di Skor Klíniko',
      assignedTasks: 'Tareas Asigná',
      startReview: 'Habri pa Evaluá',
      quantitativeMetrics: 'Skalnan Kwantitativo & Normanan',
      rawScore: 'Skor Krudo',
      standardScore: 'Skor Standar T',
      percentile: 'Persentil',
      severityLevel: 'Seberidat Klíniko',
      clinicalObservations: 'Observashonnan Klíniko',
      enterObservationsPlaceholder: 'Hinka observashonnan sikológiko...',
      finalizeSignoff: 'Aprobá i Sera Skor',
      approvedSuccess: 'Evaluashon aprobá i seyá.'
    },
    status: {
      NEW: 'Nobo',
      IN_PROGRESS: 'Den Progreso',
      COMPLETED: 'Kompletá',
      PENDING_SCORING: 'Pendiente pa Skor',
      STARTED: 'Skor Kuminsá',
      DONE: 'Skor Kompletá'
    }
  },
  es: {
    common: {
      appName: 'NAPOLI',
      tagline: 'Plataforma de Evaluación Psicológica',
      loading: 'Cargando...',
      save: 'Guardar Progreso',
      saved: 'Todos los cambios guardados',
      saving: 'Autoguardando...',
      cancel: 'Cancelar',
      submit: 'Enviar Evaluación',
      confirm: 'Confirmar',
      back: 'Anterior',
      next: 'Siguiente',
      search: 'Buscar...',
      logout: 'Cerrar Sesión',
      profile: 'Mi Perfil',
      actions: 'Acciones',
      status: 'Estado',
      date: 'Fecha',
      error: 'Ha ocurrido un error',
      success: 'Operación completada con éxito',
      language: 'Idioma',
      downloadPdf: 'Descargar Informe PDF'
    },
    auth: {
      clientLoginTitle: 'Portal del Paciente / Cliente',
      adminLoginTitle: 'Portal de Gestión y Administración',
      scoringLoginTitle: 'Portal del Profesional Evaluador',
      usernameOrEmail: 'Usuario o Correo Electrónico',
      username: 'Nombre de Usuario',
      password: 'Contraseña',
      loginButton: 'Iniciar Sesión con Seguridad',
      twoFactorTitle: 'Autenticación de Dos Factores (2FA)',
      twoFactorSubtitle: 'Introduzca el código de verificación de 6 dígitos',
      twoFactorCode: 'Código de Verificación',
      verifyCode: 'Verificar y Continuar',
      forgotPassword: '¿Olvidó su contraseña?',
      activateAccountTitle: 'Activar Cuenta de Administrador',
      newPassword: 'Nueva Contraseña (mínimo 10 caracteres)',
      confirmPassword: 'Confirmar Contraseña',
      activateButton: 'Activar y Establecer Contraseña'
    },
    client: {
      welcome: 'Bienvenido/a,',
      dashboardSubtitle: 'Aquí encontrará sus cuestionarios y evaluaciones psicológicas asignadas.',
      assignedAssessments: 'Evaluaciones Asignadas',
      newTab: 'Nuevas',
      inProgressTab: 'En Curso',
      completedTab: 'Completadas',
      startAssessment: 'Comenzar Evaluación',
      continueAssessment: 'Continuar Evaluación',
      viewResults: 'Ver Resumen',
      resultsPendingApproval: 'Resultados pendientes de revisión clínica profesional',
      dueDate: 'Fecha Límite',
      priority: 'Prioridad',
      estimatedMinutes: 'Tiempo Estimado de Realización',
      instructionsTitle: 'Instrucciones',
      readInstructionsFirst: 'Por favor, lea atentamente las instrucciones antes de continuar.',
      mandatoryNotice: 'Por favor, responda a todas las preguntas obligatorias.',
      reviewBeforeSubmit: 'Revisar Respuestas',
      confirmSubmitDialog: '¿Está seguro de que desea finalizar? Las respuestas no podrán modificarse después.',
      submissionSuccess: 'Su evaluación se ha enviado con éxito.'
    },
    admin: {
      navDashboard: 'Panel de Control',
      navTestLibrary: 'Biblioteca de Tests',
      navAssignments: 'Asignaciones',
      navClients: 'Clientes',
      navGroups: 'Grupos',
      navScoring: 'Puntuación y Resultados',
      navAudit: 'Registros de Auditoría',
      navSettings: 'Configuración del Sistema',
      totalClients: 'Total de Clientes',
      activeGroups: 'Grupos Activos',
      publishedTests: 'Tests Publicados',
      activeAssignments: 'Asignaciones Activas',
      importTestJson: 'Importar Test JSON',
      validateTest: 'Validar Esquema',
      publishTest: 'Publicar (Inmutable)',
      retireTest: 'Retirar Test',
      createAssignment: 'Asignar Evaluación',
      assignToGroup: 'Asignar al Grupo Completo',
      auditVerificationPassed: 'Cadena de hash criptográfica verificada sin alteraciones (ISO 27001)',
      auditVerificationFailed: 'Se detectó manipulación en el registro de auditoría'
    },
    scoring: {
      queueTitle: 'Cola de Evaluación Clínica',
      assignedTasks: 'Tareas de Evaluación',
      startReview: 'Abrir para Revisión',
      quantitativeMetrics: 'Escalas Cuantitativas y Baremos',
      rawScore: 'Puntuación Directa',
      standardScore: 'Puntuación T Estándar',
      percentile: 'Percentil',
      severityLevel: 'Severidad Clínica',
      clinicalObservations: 'Observaciones Clínicas del Evaluador',
      enterObservationsPlaceholder: 'Introduzca notas cualitativas y observaciones psicológicas...',
      finalizeSignoff: 'Firmar y Finalizar Puntuación',
      approvedSuccess: 'Evaluación aprobada y sellada con éxito.'
    },
    status: {
      NEW: 'Nueva',
      IN_PROGRESS: 'En Curso',
      COMPLETED: 'Completada',
      PENDING_SCORING: 'Pendiente de Calificación',
      STARTED: 'Calificación Iniciada',
      DONE: 'Calificación Finalizada'
    }
  }
};
