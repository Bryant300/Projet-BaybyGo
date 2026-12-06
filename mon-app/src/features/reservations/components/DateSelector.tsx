type DateSelectorProps = {
  dateRetrait: string;
  dateRetour: string;
  onDateRetraitChange: (valeur: string) => void;
  onDateRetourChange: (valeur: string) => void;
};
function DateSelector({
  dateRetrait,
  dateRetour,
  onDateRetraitChange,
  onDateRetourChange,
}: DateSelectorProps) {
  return (
    <div>
      <label htmlFor="date-retrait">Date de retrait</label>
      <input
        type="date"
        id="date-retrait"
        value={dateRetrait}
        onChange={(event) => onDateRetraitChange(event.target.value)}
      />

      <label htmlFor="date-retour">Date de retour</label>
      <input
        type="date"
        id="date-retour"
        value={dateRetour}
        onChange={(event) => onDateRetourChange(event.target.value)}
      />
    </div>
  );
}

export default DateSelector;
