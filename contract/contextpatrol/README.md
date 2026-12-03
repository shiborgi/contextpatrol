# ContextPatrol MCP

O MCP privado aceita POST em `/mcp` com `Authorization: Bearer <token>` e respostas JSON em Streamable HTTP
sem sessão. `GET /health` verifica o processo. `tools/list` declara `get_codebase` e `get_documentation`.
O token concede leitura aos repositórios na lista do serviço e, quando a documentação está configurada, consulta
o índice externo. O caminho local do espelho é configuração do serviço.

`get_codebase` lê um commit de um repositório cadastrado. O pedido informa o repositório, o SHA completo,
o texto da tarefa e o máximo de bytes. A resposta estruturada indica o commit analisado, arquivos com
referências e trechos opcionais, importações entre os arquivos retornados e se houve truncamento. Uma lista
de arquivos vazia é válida. O limite inclui o JSON da resposta e se aplica também ao `context.md` renderizado,
em UTF-8. O envelope JSON-RPC e seus metadados de transporte têm limite independente. SHA ausente, repositório
indisponível ou falha de análise produzem erro MCP sem detalhes do espelho.

`get_documentation` atende dois pedidos. Para uma biblioteca já indexada, informa o nome, a versão
opcional, a consulta e o máximo de bytes. A resposta traz a biblioteca, a versão pedida ou `null`, páginas
com título, URL e trecho, e se houve truncamento. Sem o serviço de documentação configurado, a ferramenta
continua listada e essa chamada responde que a documentação não está configurada. Falha de consulta não
inclui o endereço do serviço. Este processo não indexa a web: a consulta vai a um
[Grounded Docs](https://github.com/arabold/docs-mcp-server) em modo somente leitura, pela ferramenta
`search_docs`.

Para um repositório cadastrado, o mesmo método informa o repositório, o SHA completo e o máximo de bytes.
A resposta traz o repositório, o commit, o Markdown empacotado com o Repomix e se houve truncamento. O
Repomix ignora o que o `.gitignore` e os padrões padrão dele ignoram, e retira arquivos que o próprio
Repomix marca como sensíveis. Configuração executável do repositório não é carregada. SHA ausente,
repositório indisponível ou falha do empacotamento produzem erro MCP sem detalhes do espelho.

O esquema executável e o exemplo ficam neste diretório. A CLI `contextpatrol query` conserva seu próprio
contrato 1.0 e não acessa a rede.
