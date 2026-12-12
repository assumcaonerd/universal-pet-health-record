import 'clinical_form.dart';

class PrescriptionFormScreen extends ClinicalForm {
  const PrescriptionFormScreen({super.key, required super.access})
      : super(kind: 'prescriptions', title: 'Nova prescrição');
}
