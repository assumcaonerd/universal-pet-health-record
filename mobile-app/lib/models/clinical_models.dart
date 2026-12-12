const examLabels = <String, String>{
  'chiefComplaint': 'Queixa principal',
  'anamnesis': 'Anamnese',
  'weightKg': 'Peso (kg)',
  'temperatureC': 'Temperatura (°C)',
  'heartRateBpm': 'Frequência cardíaca (bpm)',
  'respiratoryRatePerMin': 'Frequência respiratória (irpm)',
  'physicalExam': 'Exame físico',
  'suspectedDiagnosis': 'Suspeita diagnóstica',
  'diagnosis': 'Diagnóstico',
  'clinicalPlan': 'Conduta clínica',
  'treatment': 'Tratamento',
  'notes': 'Observações'
};
Map<String, dynamic> examValues(Map<String, dynamic> data) => {
      for (final k in examLabels.keys)
        if (data[k] != null) k: data[k]
    };

class Prescription {
  Prescription(
      {required this.id,
      this.administrationRoute,
      this.professional,
      this.medicalRecordId,
      required this.medication,
      required this.dosage,
      required this.frequency,
      this.duration,
      this.instructions,
      this.startsAt,
      this.endsAt,
      this.intervalMinutes,
      required this.prescribedAt});
  final String id;
  final String? administrationRoute, professional, medicalRecordId;
  final String medication;
  final String dosage;
  final String frequency;
  final String? duration;
  final String? instructions;
  final DateTime? startsAt;
  final DateTime? endsAt;
  final int? intervalMinutes;
  final DateTime prescribedAt;

  factory Prescription.fromJson(Map<String, dynamic> json) => Prescription(
        id: json['id'] as String,
        administrationRoute: json['administrationRoute'] as String?,
        professional: json['veterinarian']?['name'] as String?,
        medicalRecordId: json['medicalRecordId'] as String?,
        medication: json['medication'] as String? ?? 'Medicamento',
        dosage: json['dosage'] as String? ?? '',
        frequency: json['frequency'] as String? ?? '',
        duration: json['duration'] as String?,
        instructions: json['instructions'] as String?,
        startsAt: DateTime.tryParse(json['startsAt'] as String? ?? ''),
        endsAt: DateTime.tryParse(json['endsAt'] as String? ?? ''),
        intervalMinutes: (json['intervalMinutes'] as num?)?.toInt(),
        prescribedAt:
            DateTime.tryParse(json['prescribedAt'] as String? ?? '') ??
                DateTime.fromMillisecondsSinceEpoch(0),
      );

  Map<String, dynamic> toJson() => {
        'id': id,
        'administrationRoute': administrationRoute,
        'veterinarian': {'name': professional},
        'medicalRecordId': medicalRecordId,
        'medication': medication,
        'dosage': dosage,
        'frequency': frequency,
        'duration': duration,
        'instructions': instructions,
        'startsAt': startsAt?.toIso8601String(),
        'endsAt': endsAt?.toIso8601String(),
        'intervalMinutes': intervalMinutes,
        'prescribedAt': prescribedAt.toIso8601String(),
      };
}

class Allergy {
  Allergy(
      {required this.id,
      required this.allergen,
      this.reaction,
      required this.severity,
      required this.active,
      required this.createdAt});
  final String id;
  final String allergen;
  final String? reaction;
  final String severity;
  final bool active;
  final DateTime createdAt;

  factory Allergy.fromJson(Map<String, dynamic> json) => Allergy(
        id: json['id'] as String,
        allergen: json['allergen'] as String? ?? 'Alergia',
        reaction: json['reaction'] as String?,
        severity: json['severity'] as String? ?? 'MODERATE',
        active: json['active'] as bool? ?? true,
        createdAt: DateTime.tryParse(json['createdAt'] as String? ?? '') ??
            DateTime.fromMillisecondsSinceEpoch(0),
      );

  Map<String, dynamic> toJson() => {
        'id': id,
        'allergen': allergen,
        'reaction': reaction,
        'severity': severity,
        'active': active,
        'createdAt': createdAt.toIso8601String(),
      };
}

class MedicalRecordVersion {
  MedicalRecordVersion(
      {required this.version,
      this.values = const {},
      this.diagnosis,
      this.treatment,
      this.notes,
      this.reason,
      required this.createdAt});
  final Map<String, dynamic> values;
  final int version;
  final String? diagnosis;
  final String? treatment;
  final String? notes;
  final String? reason;
  final DateTime createdAt;

  factory MedicalRecordVersion.fromJson(Map<String, dynamic> json) =>
      MedicalRecordVersion(
        values: examValues(json),
        version: json['version'] as int? ?? 1,
        diagnosis: json['diagnosis'] as String?,
        treatment: json['treatment'] as String?,
        notes: json['notes'] as String?,
        reason: json['reason'] as String?,
        createdAt: DateTime.tryParse(json['createdAt'] as String? ?? '') ??
            DateTime.fromMillisecondsSinceEpoch(0),
      );

  Map<String, dynamic> toJson() => {
        ...values,
        'version': version,
        'diagnosis': diagnosis,
        'treatment': treatment,
        'notes': notes,
        'reason': reason,
        'createdAt': createdAt.toIso8601String(),
      };
}

class MedicalRecord {
  MedicalRecord(
      {required this.id,
      this.values = const {},
      this.veterinarianId,
      this.professional,
      this.organizationId,
      required this.type,
      this.diagnosis,
      this.treatment,
      this.notes,
      required this.occurredAt,
      this.followUpAt,
      required this.currentVersion,
      required this.versions});
  final String id;
  final Map<String, dynamic> values;
  final String? professional, veterinarianId, organizationId;
  final String type;
  final String? diagnosis;
  final String? treatment;
  final String? notes;
  final DateTime occurredAt;
  final DateTime? followUpAt;
  final int currentVersion;
  final List<MedicalRecordVersion> versions;

  factory MedicalRecord.fromJson(Map<String, dynamic> json) => MedicalRecord(
        id: json['id'] as String,
        values: examValues(json),
        professional: json['veterinarian']?['name'] as String?,
        veterinarianId: json['veterinarianId'] as String?,
        organizationId: json['organizationId'] as String?,
        type: json['type'] as String? ?? 'Atendimento',
        diagnosis: json['diagnosis'] as String?,
        treatment: json['treatment'] as String?,
        notes: json['notes'] as String?,
        occurredAt: DateTime.tryParse(json['occurredAt'] as String? ?? '') ??
            DateTime.fromMillisecondsSinceEpoch(0),
        followUpAt: DateTime.tryParse(json['followUpAt'] as String? ?? ''),
        currentVersion: json['currentVersion'] as int? ?? 1,
        versions: (json['versions'] as List<dynamic>? ?? const [])
            .map((e) => MedicalRecordVersion.fromJson(
                Map<String, dynamic>.from(e as Map)))
            .toList(),
      );

  Map<String, dynamic> toJson() => {
        'id': id,
        ...values,
        'veterinarian': {'name': professional},
        'veterinarianId': veterinarianId,
        'organizationId': organizationId,
        'type': type,
        'diagnosis': diagnosis,
        'treatment': treatment,
        'notes': notes,
        'occurredAt': occurredAt.toIso8601String(),
        'followUpAt': followUpAt?.toIso8601String(),
        'currentVersion': currentVersion,
        'versions': versions.map((e) => e.toJson()).toList(),
      };
}

String severityLabel(String value) =>
    const {
      'MILD': 'Leve',
      'MODERATE': 'Moderada',
      'SEVERE': 'Grave',
      'LIFE_THREATENING': 'Risco de vida'
    }[value] ??
    value;
