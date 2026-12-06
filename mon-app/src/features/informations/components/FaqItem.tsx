type FaqItemProps = {
  question: string;
  reponse: string;
};
function FaqItem({ question, reponse }: FaqItemProps) {
  return (
    <details>
      <summary>{question}</summary>
      <p>{reponse}</p>
    </details>
  );
}
export default FaqItem;
