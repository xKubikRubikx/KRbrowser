  using BookmarkParserRemote = mojo::Remote<user_data_importer::mojom::BookmarkHtmlParser>;
  void PreviewBookmarks(int token, const base::DictValue& cmd) {
    const auto* html=cmd.FindString("html");
    if (!html || html->empty() || html->size()>16*1024*1024)
      return Reply(token,Error("limit"));
    if (parser_.is_bound()) return Reply(token,Error("busy"));
    content::ServiceProcessHost::Launch(parser_.BindNewPipeAndPassReceiver(),
        content::ServiceProcessHost::Options()
            .WithDisplayName(IDS_CONTENT_BOOKMARK_PARSER_SERVICE_DISPLAY_NAME).Pass());
    parser_.set_disconnect_handler(base::BindOnce(&KrNetworkHandler::ParseFailed,
        weak_.GetWeakPtr(),token));
    parser_->Parse(*html,base::BindOnce(&KrNetworkHandler::Parsed,weak_.GetWeakPtr(),token));
  }
  void ParseFailed(int token) {
    parser_.reset();
    Reply(token,Error("parse"));
  }
  void Parsed(int token,user_data_importer::BookmarkParser::ParsedBookmarks source) {
    parser_.reset();
    base::ListValue list;
    int skipped=0;
    size_t budget=0;
    for (const auto& item:source.bookmarks) {
      if (!item.is_folder && !PortableUrl(item.url)) { ++skipped; continue; }
      if (item.path.size()>60 || list.size()>=29000 || item.title.size()>8192)
        return Reply(token,Error("limit"));
      base::DictValue row;
      row.Set("title",base::UTF16ToUTF8(item.title));
      if (!item.is_folder) row.Set("url",item.url.spec());
      base::ListValue folders;
      budget+=item.title.size()*3+item.url.spec().size();
      for (const auto& folder:item.path) {
        if (folder.size()>8192) return Reply(token,Error("limit"));
        budget+=folder.size()*3+8;
        folders.Append(base::UTF16ToUTF8(folder));
      }
      if (budget>16*1024*1024) return Reply(token,Error("limit"));
      row.Set("path",std::move(folders));
      list.Append(std::move(row));
    }
    base::DictValue reply;
    reply.Set("ok",true);
    reply.Set("skipped",skipped);
    reply.Set("items",std::move(list));
    Reply(token,std::move(reply));
  }
  BookmarkParserRemote parser_;
