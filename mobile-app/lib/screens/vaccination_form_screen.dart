import 'clinical_form.dart';

class VaccinationFormScreen extends ClinicalForm {
  const VaccinationFormScreen({super.key, required super.access})
      : super(kind: 'vaccinations', title: 'Nova vacinação');
}
