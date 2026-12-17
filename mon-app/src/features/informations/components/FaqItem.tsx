type faqItemProps = {
  question: string;
  reponse: string;
};
function faqItem({ question, reponse }: faqItemProps) {
  return (
    <details>
      <summary>{question}</summary>
      <p>{reponse}</p>
    </details>
  );
}
export default faqItem;
