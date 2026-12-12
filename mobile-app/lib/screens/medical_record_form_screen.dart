import '../models/clinical_models.dart';
import 'clinical_form.dart';

class MedicalRecordFormScreen extends ClinicalForm {
  const MedicalRecordFormScreen(
      {super.key, required super.access, MedicalRecord? record})
      : super(
            kind: 'medical-records',
            title:
                record == null ? 'Novo atendimento' : 'Retificar atendimento',
            amend: record);
}
