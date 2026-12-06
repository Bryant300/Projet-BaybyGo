import { useId } from "react";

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
  const id = useId();
  const retraitId = `${id}-retrait`;
  const retourId = `${id}-retour`;
  return (
    <div>
      <label htmlFor={retraitId}>Date de retrait</label>
      <input
        type="date"
        id={retraitId}
        value={dateRetrait}
        onChange={(event) => onDateRetraitChange(event.target.value)}
      />

      <label htmlFor={retourId}>Date de retour</label>
      <input
        type="date"
        id={retourId}
        value={dateRetour}
        onChange={(event) => onDateRetourChange(event.target.value)}
      />
    </div>
  );
}

export default DateSelector;
