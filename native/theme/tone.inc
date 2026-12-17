class KrDocumentTone final : public GarbageCollected<KrDocumentTone>,
                             public Supplement<Document> {
 public:
  static constexpr char kSupplementName[] = "KrDocumentTone";
  explicit KrDocumentTone(Document& document) : Supplement<Document>(document) {}
  void Trace(Visitor* visitor) const override {
    Supplement<Document>::Trace(visitor);
  }
  KrTone tone;
};

void SetKrDocumentTone(const WebDocument& handle, int brightness, int contrast) {
  Document* document = handle;
  if (!document || !document->IsActive()) {
    return;
  }
  const KrTone tone{std::clamp(brightness, 85, 115) / 100.0f,
                    std::clamp(contrast, 90, 120) / 100.0f};
  auto* entry = Supplement<Document>::From<KrDocumentTone>(*document);
  if (!entry) {
    if (tone == KrTone{}) {
      return;
    }
    entry = MakeGarbageCollected<KrDocumentTone>(*document);
    Supplement<Document>::ProvideTo(*document, entry);
  }
  if (entry->tone == tone) {
    return;
  }
  entry->tone = tone;
  if (auto* layout = document->GetLayoutView()) {
    layout->InvalidatePaintForViewAndDescendants();
  }
}
