import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { callAdminApi } from '../api/adminApi';
import NewsUploader from './NewsUploader';

jest.mock('../api/adminApi', () => ({
  callAdminApi: jest.fn()
}));

jest.mock('../api/firebaseAuth', () => ({
  signOutAdmin: jest.fn()
}));

beforeEach(() => {
  jest.clearAllMocks();
  callAdminApi.mockImplementation(action =>
    action === 'admin.news.list' ? Promise.resolve([]) : Promise.resolve({})
  );
});

test('publishes optional in-article images at their selected paragraph positions', async () => {
  render(
    <MemoryRouter>
      <NewsUploader />
    </MemoryRouter>
  );

  fireEvent.change(screen.getByPlaceholderText('Give your story a clear headline'), {
    target: { value: 'A new match report' }
  });
  fireEvent.change(screen.getByPlaceholderText('Write the full announcement, report or league update...'), {
    target: { value: 'First paragraph of the report.\n\nSecond paragraph with more details.' }
  });
  fireEvent.click(screen.getByRole('button', { name: 'Add image' }));
  fireEvent.change(screen.getAllByPlaceholderText('https://example.com/image.jpg')[1], {
    target: { value: 'https://example.com/action.jpg' }
  });
  fireEvent.change(screen.getByLabelText('Place after'), {
    target: { value: '2' }
  });
  fireEvent.change(screen.getByLabelText('Caption Optional'), {
    target: { value: 'Action from the second half' }
  });
  fireEvent.click(screen.getByRole('button', { name: 'Publish article' }));

  await waitFor(() => {
    expect(callAdminApi).toHaveBeenCalledWith('admin.news.create', expect.objectContaining({
      inline_images: [{
        url: 'https://example.com/action.jpg',
        caption: 'Action from the second half',
        after_paragraph: 2
      }]
    }));
  });
});

test('formats selected article text and shows the same formatting in the live preview', async () => {
  render(
    <MemoryRouter>
      <NewsUploader />
    </MemoryRouter>
  );

  const content = screen.getByPlaceholderText('Write the full announcement, report or league update...');
  fireEvent.change(content, { target: { value: 'Hello world' } });
  content.setSelectionRange(0, 5);
  fireEvent.select(content);
  fireEvent.click(screen.getByRole('button', { name: 'Bold' }));

  expect(content).toHaveValue('**Hello** world');
  expect(screen.getByText('Hello', { selector: 'strong' })).toBeInTheDocument();

  content.setSelectionRange(10, 15);
  fireEvent.select(content);
  fireEvent.click(screen.getByRole('button', { name: 'Insert link' }));

  expect(content).toHaveValue('**Hello** [world](https://example.com)');
  expect(screen.getByRole('link', { name: 'world' }))
    .toHaveAttribute('href', 'https://example.com');
});

test('inserts a heading marker at the cursor and previews the heading', async () => {
  render(
    <MemoryRouter>
      <NewsUploader />
    </MemoryRouter>
  );

  const content = screen.getByPlaceholderText('Write the full announcement, report or league update...');
  fireEvent.click(screen.getByRole('button', { name: 'Heading' }));

  expect(content).toHaveValue('## Heading');
  expect(screen.getByRole('heading', { name: 'Heading', level: 2 }))
    .toBeInTheDocument();
});

test('shows article-row skeletons until the existing news request succeeds', async () => {
  let resolveNews;
  callAdminApi.mockReturnValue(new Promise(resolve => {
    resolveNews = resolve;
  }));

  render(
    <MemoryRouter>
      <NewsUploader />
    </MemoryRouter>
  );

  expect(screen.getByRole('status', { name: 'Loading news articles' })).toBeInTheDocument();
  expect(screen.getAllByRole('status', { name: /Loading .*article count/ })).toHaveLength(3);

  resolveNews([{
    id: 'published-1',
    title: 'Published match report',
    content: 'A complete report with enough content to be valid.',
    published: true,
    published_at: '2026-10-10T12:00:00Z'
  }]);

  expect(await screen.findByRole('heading', { name: 'Published match report' })).toBeInTheDocument();
  expect(screen.queryByRole('status', { name: 'Loading news articles' })).not.toBeInTheDocument();
  expect(screen.getByText('1', { selector: '.news-uploader-stat strong' })).toBeInTheDocument();
});

test('search, date filters, status tabs, page-size selection and pagination compose locally', async () => {
  const articles = Array.from({ length: 12 }, (_, index) => {
    const day = String(index + 1).padStart(2, '0');
    return {
      id: `published-${day}`,
      title: `Match Report ${day}`,
      content: `Full story body ${day}.`,
      published: true,
      published_at: `2026-10-${day}T12:00:00Z`
    };
  });
  articles.push({
    id: 'draft-1',
    title: 'Draft Match Report',
    content: 'Draft story content.',
    published: false,
    created_at: '2026-10-15T12:00:00Z'
  });
  callAdminApi.mockResolvedValue(articles);

  render(
    <MemoryRouter>
      <NewsUploader />
    </MemoryRouter>
  );

  expect(await screen.findByRole('heading', { name: 'Match Report 12' })).toBeInTheDocument();
  expect(screen.getByText('12', { selector: '.news-uploader-stat strong' })).toBeInTheDocument();
  expect(screen.getByText('1', { selector: '.news-uploader-stat strong' })).toBeInTheDocument();
  expect(screen.getByText('Page 1 of 2')).toBeInTheDocument();
  expect(screen.queryByRole('heading', { name: 'Match Report 02' })).not.toBeInTheDocument();

  fireEvent.click(screen.getByRole('button', { name: 'Next' }));
  expect(screen.getByText('Page 2 of 2')).toBeInTheDocument();
  expect(screen.getByRole('heading', { name: 'Match Report 02' })).toBeInTheDocument();

  fireEvent.change(screen.getByRole('searchbox', { name: 'Search article headlines' }), {
    target: { value: 'Match Report 01' }
  });
  expect(screen.getByText('Page 1 of 1')).toBeInTheDocument();
  expect(screen.getByRole('heading', { name: 'Match Report 01' })).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Clear search' }));

  fireEvent.change(screen.getByLabelText('From date'), { target: { value: '2026-10-10' } });
  fireEvent.change(screen.getByLabelText('To date'), { target: { value: '2026-10-12' } });
  expect(screen.getByRole('heading', { name: 'Match Report 12' })).toBeInTheDocument();
  expect(screen.getByRole('heading', { name: 'Match Report 10' })).toBeInTheDocument();
  expect(screen.queryByRole('heading', { name: 'Match Report 09' })).not.toBeInTheDocument();

  fireEvent.click(screen.getByRole('button', { name: /Drafts/ }));
  expect(screen.getByRole('heading', { name: 'No articles match these filters' })).toBeInTheDocument();
  fireEvent.click(screen.getAllByRole('button', { name: 'Clear filters' })[0]);
  expect(screen.getByRole('heading', { name: 'Draft Match Report' })).toBeInTheDocument();
  expect(screen.getByText('Draft')).toBeInTheDocument();

  fireEvent.click(screen.getByRole('button', { name: /All/ }));
  fireEvent.change(screen.getByLabelText('Articles per page'), { target: { value: '20' } });
  expect(screen.getByText('Page 1 of 1')).toBeInTheDocument();
  expect(screen.getByRole('heading', { name: 'Match Report 01' })).toBeInTheDocument();
  expect(callAdminApi).toHaveBeenCalledTimes(1);
});

test('preserves article view, edit and confirmed delete actions', async () => {
  const article = {
    id: 'article-1',
    title: 'A published story',
    subtitle: '',
    content: 'A complete article body that can be edited by an authorised editor.',
    published: true,
    published_at: '2026-10-10T12:00:00Z'
  };
  callAdminApi.mockResolvedValue([article]);
  const scrollTo = jest.spyOn(window, 'scrollTo').mockImplementation(() => {});
  const confirm = jest.spyOn(window, 'confirm').mockReturnValue(true);

  render(
    <MemoryRouter>
      <NewsUploader />
    </MemoryRouter>
  );

  await screen.findByRole('heading', { name: 'A published story' });
  expect(screen.getByRole('link', { name: 'View' })).toHaveAttribute('href', '/news/article-1');
  fireEvent.click(screen.getByRole('button', { name: 'Edit' }));
  expect(screen.getByPlaceholderText('Give your story a clear headline')).toHaveValue('A published story');
  fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
  await waitFor(() => {
    expect(callAdminApi).toHaveBeenCalledWith('admin.news.delete', { id: 'article-1' });
  });
  expect(confirm).toHaveBeenCalledWith('Delete this news item?');
  scrollTo.mockRestore();
  confirm.mockRestore();
});

test('shows a retryable load error instead of an empty-list message', async () => {
  callAdminApi
    .mockRejectedValueOnce(new Error('News unavailable'))
    .mockResolvedValueOnce([{
      id: 'retry-article',
      title: 'Recovered story',
      content: 'A complete article after retry.',
      published: true
    }]);

  render(
    <MemoryRouter>
      <NewsUploader />
    </MemoryRouter>
  );

  expect(await screen.findByRole('alert')).toHaveTextContent('News unavailable');
  fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
  expect(await screen.findByRole('heading', { name: 'Recovered story' })).toBeInTheDocument();
  expect(screen.queryByRole('status', { name: 'Loading news articles' })).not.toBeInTheDocument();
});
